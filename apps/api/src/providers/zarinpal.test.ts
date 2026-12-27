import { describe, expect, it } from 'vitest';
import { RefundNotSent } from './payment';
import { ZarinpalPaymentProvider } from './zarinpal';

const MERCHANT = '00000000-0000-4000-8000-000000000000';
const AUTHORITY = 'A0000000000000000000000000006qpmlj8d';
type Call = { url: string; body: Record<string, unknown>; auth: string | null };
/** answers in turn; a string = the connection breaks */
function make(answers: (object | 'broken')[], sandbox = false) {
  const calls: Call[] = [];
  const provider = new ZarinpalPaymentProvider({
    merchantId: MERCHANT,
    accessToken: 'secret-token',
    terminalId: '42',
    webUrl: 'https://web.example',
    sandbox,
    fetch: async (url, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(url),
        body: JSON.parse(String(init?.body)),
        auth: headers.get('authorization'),
      });
      const a = answers.shift()!;
      if (a === 'broken') throw new TypeError('fetch failed');
      return Response.json(a);
    },
  });
  return { provider, calls };
}
const start = { id: 'p1', amountToman: 149_000, description: 'نشان سپانسری' };
const paid = { reference: AUTHORITY, amountToman: 149_000, result: { Status: 'OK' } };
const failure = (code: number) => ({ data: [], errors: { code, message: 'x', validations: [] } });

describe('zarinpal', () => {
  it('asks for rials and sends the payer to the page of the bank', async () => {
    const { provider, calls } = make([{ data: { code: 100, authority: AUTHORITY }, errors: [] }]);
    expect(await provider.start(start)).toEqual({
      reference: AUTHORITY,
      url: `https://payment.zarinpal.com/pg/StartPay/${AUTHORITY}`,
    });
    expect(calls[0]).toMatchObject({
      url: 'https://payment.zarinpal.com/pg/v4/payment/request.json',
      body: {
        merchant_id: MERCHANT,
        amount: 1_490_000,
        currency: 'IRR',
        callback_url: 'https://web.example/business/pay/p1/back',
      },
    });
  });

  it('the sandbox is another server, and its payments are called so', async () => {
    const { provider, calls } = make(
      [{ data: { code: 100, authority: AUTHORITY }, errors: [] }],
      true,
    );
    expect(provider.name).toBe('zarinpal-sandbox');
    expect((await provider.start(start)).url).toContain('https://sandbox.zarinpal.com/');
    expect(calls[0]!.url).toContain('https://sandbox.zarinpal.com/');
    // there is no sandbox for refunds, and nothing to give back
    expect(await provider.refund({ receipt: '1', amountToman: 149_000 })).toEqual({
      reference: 'sandbox',
    });
    expect(calls).toHaveLength(1);
  });

  it('believes only its own question, not what came back with the payer', async () => {
    const ok = make([{ data: { code: 100, ref_id: 201 }, errors: [] }]);
    expect(await ok.provider.verify(paid)).toEqual({ receipt: '201' });
    expect(ok.calls[0]!.body).toMatchObject({ amount: 1_490_000, authority: AUTHORITY });
    // asked before, but the answer got lost
    const again = make([{ data: { code: 101, ref_id: 201 }, errors: [] }]);
    expect(await again.provider.verify({ ...paid, result: null })).toEqual({ receipt: '201' });
    for (const code of [-50, -51, -54])
      expect(await make([failure(code)]).provider.verify(paid)).toBeNull();
    const cancelled = make([]);
    expect(await cancelled.provider.verify({ ...paid, result: { Status: 'NOK' } })).toBeNull();
    expect(cancelled.calls).toEqual([]);
  });

  it('an answer it does not know leaves the payment open instead of calling it unpaid', async () => {
    for (const a of [failure(-9), { data: { code: 100 } }, {}, 'broken'] as const)
      await expect(make([a]).provider.verify(paid)).rejects.toThrow();
  });

  const session = (rows: object[]) => ({ data: { Session: rows } });
  const refunded = (status: string) => ({
    data: { resource: { id: 'r9', timeline: { refund_status: status } } },
  });
  const refund = { receipt: '201', amountToman: 149_000 };

  it('gives the whole amount back for exactly this transaction', async () => {
    const { provider, calls } = make([
      session([{ id: '77', amount: 1_490_000 }]),
      refunded('PENDING'),
    ]);
    expect(await provider.refund(refund)).toEqual({ reference: 'r9' });
    expect(calls.map((c) => [c.url, c.auth])).toEqual(
      Array(2).fill(['https://next.zarinpal.com/api/v4/graphql/', 'Bearer secret-token']),
    );
    expect(calls[1]!.body.variables).toMatchObject({ session_id: '77', amount: 1_490_000 });
  });

  it('sends nothing when the transaction is not clear, and can be tried again', async () => {
    const two = [
      { id: '77', amount: 1_490_000 },
      { id: '78', amount: 1_490_000 },
    ];
    for (const a of [
      session([]),
      session(two),
      session([{ id: '77', amount: 5 }]),
      'broken',
    ] as const) {
      const { provider, calls } = make([a]);
      await expect(provider.refund(refund)).rejects.toBeInstanceOf(RefundNotSent);
      expect(calls).toHaveLength(1);
    }
  });

  it('when the answer to the refund itself is lost, it says that it does not know', async () => {
    for (const a of ['broken', { errors: [{ message: 'x' }] }, refunded('FAILED')] as const) {
      const { provider } = make([session([{ id: '77', amount: 1_490_000 }]), a]);
      const e = await provider.refund(refund).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(RefundNotSent);
      expect(String(e)).not.toContain('secret-token');
    }
  });
});
