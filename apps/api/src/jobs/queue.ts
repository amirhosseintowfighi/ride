import type { Prisma, PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

export const MAX_ATTEMPTS = 5;
/** a `running` job whose worker died is retried after this */
export const STALE_AFTER_MS = 10 * 60_000;

export interface JobRow {
  id: string;
  kind: string;
  payload: unknown;
  attempts: number;
}

export type JobHandler = (payload: unknown) => Promise<void>;

/** Enqueue inside the caller's transaction, so a job exists iff its data was committed. */
export function enqueue(db: Db, kind: string, payload: Prisma.InputJsonValue, runAfter?: Date) {
  return db.job.create({ data: { kind, payload, runAfter } });
}

/** Claim one due job atomically; concurrent workers never get the same row (SKIP LOCKED). */
export async function claim(prisma: PrismaClient, kinds: string[]): Promise<JobRow | null> {
  const stale = new Date(Date.now() - STALE_AFTER_MS);
  const rows = await prisma.$queryRaw<JobRow[]>`
    UPDATE "Job" SET status = 'running', "lockedAt" = now(), attempts = attempts + 1, "updatedAt" = now()
    WHERE id = (
      SELECT id FROM "Job"
      WHERE kind = ANY(${kinds}::text[])
        AND ((status = 'queued' AND "runAfter" <= now()) OR (status = 'running' AND "lockedAt" < ${stale}))
      ORDER BY "createdAt"
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id::text AS id, kind, payload, attempts`;
  return rows[0] ?? null;
}

/** Retry with exponential backoff (30 s, 60 s, 120 s, …); give up after MAX_ATTEMPTS. */
export async function finish(
  prisma: PrismaClient,
  job: JobRow,
  error: unknown | null,
): Promise<void> {
  if (error === null) {
    await prisma.job.update({
      where: { id: job.id },
      data: { status: 'done', lockedAt: null, lastError: null },
    });
    return;
  }
  const failed = job.attempts >= MAX_ATTEMPTS;
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: failed ? 'failed' : 'queued',
      lockedAt: null,
      lastError: String(error instanceof Error ? error.message : error).slice(0, 2000),
      runAfter: new Date(Date.now() + 30_000 * 2 ** (job.attempts - 1)),
    },
  });
}

/** Run due jobs until none is left. Returns how many ran. */
export async function drain(
  prisma: PrismaClient,
  handlers: Record<string, JobHandler>,
  log?: (msg: string, e?: unknown) => void,
): Promise<number> {
  let n = 0;
  for (;;) {
    const job = await claim(prisma, Object.keys(handlers));
    if (!job) return n;
    n++;
    try {
      await handlers[job.kind]!(job.payload);
      await finish(prisma, job, null);
    } catch (e) {
      log?.(`job ${job.kind} ${job.id} failed (attempt ${job.attempts})`, e);
      await finish(prisma, job, e);
    }
  }
}

/** In-process worker: polls every `intervalMs`. Returns a stop function that waits for the loop. */
export function startWorker(
  prisma: PrismaClient,
  handlers: Record<string, JobHandler>,
  opts: { intervalMs?: number; log?: (msg: string, e?: unknown) => void } = {},
): () => Promise<void> {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<unknown> = Promise.resolve();
  const tick = () => {
    running = drain(prisma, handlers, opts.log)
      .catch((e) => opts.log?.('job worker error', e))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, opts.intervalMs ?? 2000);
      });
  };
  tick();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
