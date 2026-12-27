/** W3: business accounts, claims on places, owners' answers to reviews, and the staff queues. */
import type {
  AdminClaim,
  ClaimBody,
  ClaimFields,
  MyBusiness,
  Place,
  ReviewList,
} from '@ride/shared';
import { DEFAULT_LIMITS } from '@ride/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DELETE_FILES_JOB } from './account/delete';
import { DECISION_SMS_JOB } from './business/sms';
import { jobHandlers } from './jobs/handlers';
import { drain } from './jobs/queue';
import type { MockNotificationProvider } from './providers/notification';
import { harness } from './test/harness';

let h: Awaited<ReturnType<typeof harness>>;
type Headers = Record<string, string>;
let editor: Headers;
let moderator: Headers;
const places: string[] = [];
const AT = { lat: 32.4 + Math.random() / 10, lon: 57.1 + Math.random() / 10 };

const call = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  who?: Headers,
  payload?: object,
) => h.app.inject({ method, url, headers: who, ...(payload && { payload }) });
async function ok<T>(r: Awaited<ReturnType<typeof call>>): Promise<T> {
  expect(r.statusCode, r.body.slice(0, 300)).toBeLessThan(300);
  return (r.body ? r.json() : null) as T;
}
const refused = (r: Awaited<ReturnType<typeof call>>) => [r.statusCode, r.json().error];

const FIELDS: ClaimFields = {
  categoryKey: 'repair',
  name: 'تعمیرگاه آزمایشی',
  ...AT,
  address: 'نشانی آزمایشی',
  phone: '021-5550101',
  openingHours: 'Sa-Th 08:00-20:00',
};
const EVIDENCE = 'با همین شماره زنگ بزنید.';
const proof = { kind: 'phone', number: '021-5550101' } as const;

async function owner(approved = true) {
  const me = await h.as('rider');
  await ok(
    await call('PUT', '/business', me, { name: 'موتورسازی آزمایشی', contactPhone: '۰۹۱۲۱۱۱۲۲۳۳' }),
  );
  const id = (await mine(me)).id;
  if (approved)
    await ok(await call('POST', `/admin/businesses/${id}/status`, editor, { status: 'approved' }));
  return { me, id };
}
const mine = async (who: Headers) =>
  (await ok<MyBusiness>(await call('GET', '/business', who))).business!;
const claim = async (who: Headers, body: ClaimBody) =>
  (await ok<{ id: string }>(await call('POST', '/business/claims', who, body))).id;
const queued = async (id: string) =>
  (await ok<{ items: AdminClaim[] }>(await call('GET', `/admin/place-claims?id=${id}`, editor)))
    .items[0]!;
const decide = async (
  id: string,
  decision: 'approved' | 'rejected' = 'approved',
  reason?: string,
) =>
  call('POST', `/admin/place-claims/${id}/decision`, editor, {
    decision,
    reason,
    version: (await queued(id)).version,
  });
async function newPlace(name = 'مکان بی‌صاحب') {
  const p = await ok<{ id: string }>(
    await call('POST', '/admin/places', editor, { categoryKey: 'repair', name, ...AT }),
  );
  places.push(p.id);
  return p.id;
}
async function addPhoto(who: Headers, id: string, purpose: string) {
  const jpeg = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#888' } })
    .jpeg()
    .toBuffer();
  const b = 'x-ride-boundary';
  return h.app.inject({
    method: 'POST',
    url: `/business/claims/${id}/photos?purpose=${purpose}`,
    headers: { ...who, 'content-type': `multipart/form-data; boundary=${b}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      jpeg,
      Buffer.from(`\r\n--${b}--\r\n`),
    ]),
  });
}

beforeAll(async () => {
  h = await harness();
  editor = await h.as('editor');
  moderator = await h.as('moderator');
});
afterAll(async () => {
  await h.deps.prisma.place.deleteMany({ where: { id: { in: places } } });
  await h.deps.prisma.businessAccount.deleteMany({ where: { name: 'موتورسازی آزمایشی' } });
  await h.close();
});

describe('a business account', () => {
  it('waits for staff, who approve, refuse or suspend it with a reason', async () => {
    const { me, id } = await owner(false);
    expect(await mine(me)).toMatchObject({ status: 'pending', contactPhone: '09121112233' });
    const set = (body: object, who = editor) =>
      call('POST', `/admin/businesses/${id}/status`, who, body);
    expect((await set({ status: 'rejected' })).statusCode).toBe(400); // no reason
    expect((await set({ status: 'approved' }, moderator)).statusCode).toBe(403);
    await ok(await set({ status: 'rejected', reason: 'نام کامل نیست' }));
    expect(await mine(me)).toMatchObject({ status: 'rejected', statusReason: 'نام کامل نیست' });
    expect(
      refused(
        await call('POST', '/business/claims', me, {
          kind: 'new',
          proof,
          fields: FIELDS,
          evidence: EVIDENCE,
        }),
      ),
    ).toEqual([403, 'business_rejected']);
    // corrected: back into the queue
    await ok(
      await call('PUT', '/business', me, {
        name: 'موتورسازی آزمایشی',
        contactPhone: '021-5550102',
      }),
    );
    expect((await mine(me)).status).toBe('pending');
    await ok(await set({ status: 'approved' }));
    // an approved name can't be swapped for another
    expect(
      refused(
        await call('PUT', '/business', me, { name: 'نام دیگر', contactPhone: '021-5550102' }),
      ),
    ).toEqual([409, 'business_approved']);
    expect(refused(await set({ status: 'rejected', reason: 'دیر است' }))).toEqual([
      409,
      'wrong_status',
    ]);
    await ok(await set({ status: 'suspended', reason: 'شکایت' }));
    expect(
      refused(
        await call('POST', '/business/claims', me, {
          kind: 'new',
          proof,
          fields: FIELDS,
          evidence: EVIDENCE,
        }),
      ),
    ).toEqual([403, 'business_suspended']);
  });

  it('is not for staff, and keeps the phone number out of the log', async () => {
    expect(
      refused(
        await call('PUT', '/business', editor, { name: 'الف ب', contactPhone: '021-5550102' }),
      ),
    ).toEqual([403, 'staff_account']);
    const { id } = await owner();
    const log = await h.deps.prisma.auditLog.findMany({ where: { entityId: id } });
    expect(log.map((x) => x.action)).toEqual(['business.status']);
    expect(JSON.stringify(log.map((x) => [x.before, x.after]))).not.toContain('0912');
  });
});

describe('claims', () => {
  it('a new place is nowhere before it is approved, and never comes verified', async () => {
    const { me, id: businessId } = await owner(false);
    const id = await claim(me, {
      kind: 'new',
      proof,
      evidence: EVIDENCE,
      fields: { ...FIELDS, verified: true, testedNote: 'x' } as ClaimFields,
    });
    expect(await h.deps.prisma.place.count({ where: { businessId } })).toBe(0);
    expect((await addPhoto(me, id, 'evidence')).statusCode).toBe(201);
    expect((await addPhoto(me, id, 'place')).statusCode).toBe(201);
    const row = await queued(id);
    expect(row).toMatchObject({
      kind: 'new',
      proof: 'phone',
      evidence: EVIDENCE,
      fields: { name: FIELDS.name },
      business: { status: 'pending' },
    });
    expect(refused(await decide(id))).toEqual([409, 'business_not_approved']);
    await ok(
      await call('POST', `/admin/businesses/${businessId}/status`, editor, { status: 'approved' }),
    );

    const file = await h.app.inject({
      url: `/admin/claim-photos/${row.photos[0]!.id}/file`,
      headers: editor,
    });
    expect([file.statusCode, file.headers['cache-control']]).toEqual([200, 'private, no-store']);
    const evidenceKey = (
      await h.deps.prisma.placeClaimPhoto.findFirstOrThrow({
        where: { claimId: id, purpose: 'evidence' },
      })
    ).storageKey;

    await ok(await decide(id));
    const done = (await mine(me)).claims[0]!;
    places.push(done.placeId!);
    expect(done).toMatchObject({ status: 'approved', photos: [] });
    const p = await ok<Place>(await call('GET', `/places/${done.placeId}`));
    expect(p).toMatchObject({
      name: FIELDS.name,
      phone: FIELDS.phone,
      verified: false,
      source: 'user',
      photos: [],
    });
    const db = await h.deps.prisma.place.findUniqueOrThrow({
      where: { id: p.id },
      include: { photos: true },
    });
    expect(db).toMatchObject({ testedNote: null, businessId });
    // the picture for the page goes the way of every photo; the document is gone
    expect(db.photos.map((x) => x.moderation)).toEqual(['pending']);
    await drain(h.deps.prisma, { [DELETE_FILES_JOB]: jobHandlers(h.deps)[DELETE_FILES_JOB]! });
    expect(await h.deps.providers.storage.get(evidenceKey)).toBeNull();
    expect(await h.deps.providers.storage.get(db.photos[0]!.storageKey)).not.toBeNull();
  });

  it('a decision counts only for what was on the screen', async () => {
    const { me } = await owner();
    const id = await claim(me, { kind: 'new', proof, evidence: EVIDENCE, fields: FIELDS });
    const { version } = await queued(id);
    await ok(await addPhoto(me, id, 'evidence'));
    expect(
      refused(
        await call('POST', `/admin/place-claims/${id}/decision`, editor, {
          decision: 'approved',
          version,
        }),
      ),
    ).toEqual([409, 'claim_changed']);
    expect(
      (
        await call('POST', `/admin/place-claims/${id}/decision`, moderator, {
          decision: 'approved',
          version,
        })
      ).statusCode,
    ).toBe(403);
    await ok(await decide(id, 'rejected', 'عکس جواز خوانا نیست'));
    expect((await mine(me)).claims[0]).toMatchObject({
      status: 'rejected',
      reason: 'عکس جواز خوانا نیست',
    });
    expect(refused(await decide(id))).toEqual([409, 'claim_decided']);
    expect(refused(await addPhoto(me, id, 'evidence'))).toEqual([409, 'claim_decided']);
  });

  it('an existing place: one owner, unless that business was closed by staff', async () => {
    const placeId = await newPlace();
    const a = await owner();
    const b = await owner();
    const first = await claim(a.me, { kind: 'existing', placeId, proof, evidence: EVIDENCE });
    expect(
      (
        await call('POST', '/business/claims', a.me, {
          kind: 'existing',
          placeId,
          proof,
          evidence: EVIDENCE,
        })
      ).statusCode,
    ).toBe(409);
    // one open request per place; whoever disagrees says so, and staff look at both
    const body: ClaimBody = { kind: 'existing', placeId, proof, evidence: EVIDENCE };
    expect(refused(await call('POST', '/business/claims', b.me, body))).toEqual([
      409,
      'place_disputed',
    ]);
    const second = await claim(b.me, { ...body, dispute: true });
    expect(await queued(first)).toMatchObject({ dispute: false, rivals: 1 });
    expect(await queued(second)).toMatchObject({ dispute: true, rivals: 1, heldBy: null });
    await ok(await decide(first));
    expect((await queued(second)).heldBy).toBe('موتورسازی آزمایشی');
    expect((await mine(a.me)).places.map((p) => p.id)).toEqual([placeId]);
    // staff side with the other one: the place changes hands
    await ok(await decide(second));
    expect((await mine(b.me)).places.map((p) => p.id)).toEqual([placeId]);
    expect((await mine(a.me)).places).toEqual([]);
    // and a place that has an owner can only be disputed
    expect(refused(await call('POST', '/business/claims', a.me, body))).toEqual([
      409,
      'place_disputed',
    ]);
  });

  it('two at the same moment: one gets the place in the queue', async () => {
    const placeId = await newPlace();
    const both = await Promise.all([owner(), owner()]);
    const codes = await Promise.all(
      both.map(async ({ me }) =>
        call('POST', '/business/claims', me, { kind: 'existing', placeId, proof }),
      ),
    );
    expect(codes.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });

  it('is proved by the number of the place, its sign or the licence', async () => {
    const { me } = await owner();
    const placeId = await newPlace();
    const check = async () => (await queued(id)).phoneCheck;
    expect(
      (await call('POST', '/business/claims', me, { kind: 'existing', placeId })).statusCode,
    ).toBe(400);
    let id = await claim(me, { kind: 'existing', placeId, proof });
    expect(await check()).toEqual({ number: '021-5550101', place: 'none', signedIn: false });
    const setPhone = (phone: string) =>
      h.deps.prisma.place.update({ where: { id: placeId }, data: { phone } });
    await setPhone('+98 21 555 0101');
    expect((await check())!.place).toBe('same');
    await setPhone('021-5550999');
    expect((await check())!.place).toBe('different');
    await ok(await call('DELETE', `/business/claims/${id}`, me));

    // the number they signed in with was checked by SMS
    const { sub } = h.app.jwt.decode<{ sub: string }>(me.authorization!.slice(7))!;
    const user = await h.deps.prisma.user.findUniqueOrThrow({ where: { id: sub } });
    const number = user.phoneE164.replace('+98', '0');
    id = await claim(me, { kind: 'existing', placeId, proof: { kind: 'phone', number } });
    expect(await check()).toMatchObject({ signedIn: true });
    await ok(await call('DELETE', `/business/claims/${id}`, me));

    for (const kind of ['sign', 'licence'] as const) {
      id = await claim(me, { kind: 'existing', placeId, proof: { kind } });
      expect(await queued(id)).toMatchObject({ proof: kind, phoneCheck: null });
      expect(refused(await decide(id))).toEqual([409, 'no_evidence_photo']);
      expect((await addPhoto(me, id, 'evidence')).statusCode).toBe(201);
      if (kind === 'sign') await ok(await call('DELETE', `/business/claims/${id}`, me));
      else await ok(await decide(id));
    }
  });

  it('the owner gets an SMS after the decision, with the reason of a no', async () => {
    const { me, id: business } = await owner();
    const sent = async (what: { claim: string } | { business: string }) => {
      const jobs = await h.deps.prisma.job.findMany({ where: { kind: DECISION_SMS_JOB } });
      const mine = jobs.filter((j) => JSON.stringify(j.payload) === JSON.stringify(what));
      expect(mine.length).toBeGreaterThan(0);
      const outbox = (h.deps.providers.notification as MockNotificationProvider).outbox;
      const before = outbox.length;
      await jobHandlers(h.deps)[DECISION_SMS_JOB]!(what);
      return outbox.slice(before).map((m) => [m.kind, m.body]);
    };
    const id = await claim(me, { kind: 'new', proof, fields: FIELDS });
    await ok(await decide(id, 'rejected', 'شماره جواب نداد'));
    expect(await sent({ claim: id })).toEqual([
      ['sms', `رکاب: درخواستت برای «${FIELDS.name}» رد شد. دلیل: شماره جواب نداد`],
    ]);
    const yes = await claim(me, { kind: 'new', proof, fields: FIELDS });
    await ok(await decide(yes));
    places.push((await mine(me)).places[0]!.id);
    expect(await sent({ claim: yes })).toEqual([
      ['sms', `رکاب: درخواستت برای «${FIELDS.name}» تأیید شد.`],
    ]);
    expect((await sent({ business }))[0]![1]).toContain('تأیید شد');
    // nobody is left to tell
    expect((await call('DELETE', '/me', me)).statusCode).toBe(204);
    expect(await sent({ claim: id })).toEqual([]);
  });

  it('an edit waits too, only for an own place, and leaves badge and note alone', async () => {
    const placeId = await newPlace();
    await h.deps.prisma.place.update({
      where: { id: placeId },
      data: { verified: true, testedNote: 'رفتیم' },
    });
    const { me } = await owner();
    const edit: ClaimBody = {
      kind: 'edit',
      placeId,
      fields: { ...FIELDS, name: 'نام تازه', phone: null },
    };
    expect(refused(await call('POST', '/business/claims', me, edit))).toEqual([
      403,
      'not_your_place',
    ]);
    await ok(
      await decide(await claim(me, { kind: 'existing', placeId, proof, evidence: EVIDENCE })),
    );
    const id = await claim(me, edit);
    expect((await ok<Place>(await call('GET', `/places/${placeId}`))).name).toBe('مکان بی‌صاحب');
    expect((await queued(id)).current).toMatchObject({ name: 'مکان بی‌صاحب' });
    await ok(await decide(id));
    expect(await ok<Place>(await call('GET', `/places/${placeId}`))).toMatchObject({
      name: 'نام تازه',
      phone: null,
      verified: true,
    });
    expect(
      (await h.deps.prisma.place.findUniqueOrThrow({ where: { id: placeId } })).testedNote,
    ).toBe('رفتیم');
  });

  it('shows staff what is near a new place, takes back an open request, and knows its limits', async () => {
    const near = await newPlace('همسایه');
    const { me } = await owner();
    const id = await claim(me, { kind: 'new', proof, evidence: EVIDENCE, fields: FIELDS });
    expect((await queued(id)).nearby.map((n) => n.id)).toContain(near);
    const stranger = await owner();
    expect((await call('DELETE', `/business/claims/${id}`, stranger.me)).statusCode).toBe(404);
    await ok(await call('DELETE', `/business/claims/${id}`, me));
    expect((await mine(me)).claims).toEqual([]);
    for (let i = 0; i < DEFAULT_LIMITS.maxOpenClaims; i++)
      await claim(me, { kind: 'new', proof, evidence: EVIDENCE, fields: FIELDS });
    expect(
      refused(
        await call('POST', '/business/claims', me, {
          kind: 'new',
          proof,
          evidence: EVIDENCE,
          fields: FIELDS,
        }),
      ),
    ).toEqual([409, 'too_many_claims']);
    const bad = {
      kind: 'new',
      proof,
      evidence: EVIDENCE,
      fields: { ...FIELDS, openingHours: 'هر وقت شد' },
    };
    expect((await call('POST', '/business/claims', me, bad)).statusCode).toBe(400);
  });
});

describe('answers to reviews', () => {
  it('one short answer, public after moderation, and the review stays as it is', async () => {
    const placeId = await newPlace();
    const { me } = await owner();
    await ok(
      await decide(await claim(me, { kind: 'existing', placeId, proof, evidence: EVIDENCE })),
    );
    const rider = await h.as('rider');
    const write = async (text: string) => {
      const r = await ok<{ id: string }>(
        await call('PUT', `/places/${placeId}/review`, rider, { stars: 2, text }),
      );
      await h.deps.prisma.placeReview.update({
        where: { id: r.id },
        data: { moderation: 'approved' },
      });
      return r.id;
    };
    const reviewId = await write('دیر باز کردند');
    const url = `/business/places/${placeId}/reviews/${reviewId}/reply`;
    const stranger = await owner();
    expect((await call('PUT', url, stranger.me, { text: 'سلام' })).statusCode).toBe(403);
    await ok(await call('PUT', url, me, { text: 'از این به بعد سر وقت باز می‌کنیم.' }));
    const seen = async () =>
      (await ok<ReviewList>(await call('GET', `/places/${placeId}/reviews`))).items[0]!;
    expect((await seen()).reply).toBeNull();

    const [q] = (
      await ok<{ items: { id: string; version: string; review: object }[] }>(
        await call('GET', `/admin/review-replies?placeId=${placeId}`, moderator),
      )
    ).items;
    expect(q!.review).toEqual({ stars: 2, text: 'دیر باز کردند' });
    await ok(
      await call('POST', `/admin/review-replies/${q!.id}/moderation`, moderator, {
        decision: 'approved',
        version: q!.version,
      }),
    );
    expect(await seen()).toMatchObject({
      stars: 2,
      text: 'دیر باز کردند',
      reply: { text: 'از این به بعد سر وقت باز می‌کنیم.' },
    });

    // the rider writes something else: an answer to the old words may not stand under the new ones
    await write('حالا خوب است');
    expect((await seen()).reply).toBeNull();
    // a business has no way to a review itself
    for (const m of ['PUT', 'DELETE'] as const)
      expect(
        (
          await call(
            m,
            `/business/places/${placeId}/reviews/${reviewId}`,
            me,
            m === 'PUT' ? { stars: 5 } : undefined,
          )
        ).statusCode,
      ).toBe(404);
  });

  it('an owner does not rate the own place', async () => {
    const placeId = await newPlace();
    const { me } = await owner();
    const r = await ok<{ id: string }>(
      await call('PUT', `/places/${placeId}/review`, me, { stars: 5 }),
    );
    await h.deps.prisma.placeReview.update({
      where: { id: r.id },
      data: { moderation: 'approved' },
    });
    await ok(
      await decide(await claim(me, { kind: 'existing', placeId, proof, evidence: EVIDENCE })),
    );
    expect(
      (await ok<ReviewList>(await call('GET', `/places/${placeId}/reviews`))).rating,
    ).toBeNull();
    expect(refused(await call('PUT', `/places/${placeId}/review`, me, { stars: 5 }))).toEqual([
      403,
      'own_place',
    ]);
  });
});

it('deleting the account of the owner closes the business; the place stays', async () => {
  const placeId = await newPlace();
  const { me, id } = await owner();
  await ok(await decide(await claim(me, { kind: 'existing', placeId, proof, evidence: EVIDENCE })));
  const open = await claim(me, { kind: 'new', proof, evidence: EVIDENCE, fields: FIELDS });
  await ok(await addPhoto(me, open, 'evidence'));
  const { storageKey } = await h.deps.prisma.placeClaimPhoto.findFirstOrThrow({
    where: { claimId: open },
  });
  expect((await call('DELETE', '/me', me)).statusCode).toBe(204);
  expect(await h.deps.prisma.businessAccount.count({ where: { id } })).toBe(0);
  expect(await h.deps.prisma.place.findUniqueOrThrow({ where: { id: placeId } })).toMatchObject({
    businessId: null,
  });
  const jobs = await h.deps.prisma.job.findMany({
    where: { kind: 'files.delete' },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });
  expect(JSON.stringify(jobs.map((j) => j.payload))).toContain(storageKey);
  const log = await h.deps.prisma.auditLog.findMany({
    where: { entityType: { in: ['BusinessAccount', 'PlaceClaim'] }, entityId: { in: [id, open] } },
  });
  expect(log.every((x) => x.before === null && x.after === null)).toBe(true);
});
