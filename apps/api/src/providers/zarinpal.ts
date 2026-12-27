import { ProviderError } from './errors';
import { RefundNotSent, type PaymentProvider } from './payment';

/**
 * Zarinpal. Built from their Node SDK (2.2.0) and what search shows of their documents, and NOT yet
 * tried against their servers, which can't be reached from where it was written. While this is
 * false, production refuses it (config.ts). Before it becomes true: docs/manual-tests/W7.md.
 */
export const ZARINPAL_TESTED = false;

interface Options {
  merchantId: string;
  /** for refunds only */
  accessToken: string;
  terminalId: string;
  /** address of apps/web, where the payer comes back to */
  webUrl: string;
  sandbox: boolean;
  fetch?: typeof fetch;
}
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

const PAID = 100;
const PAID_AND_ASKED_BEFORE = 101;
/** another amount was paid, not paid, no such payment: they give back what was not verified */
const NOT_PAID = [-50, -51, -54];
const GRAPHQL = 'https://next.zarinpal.com/api/v4/graphql/';

export class ZarinpalPaymentProvider implements PaymentProvider {
  readonly name;
  private readonly base;
  constructor(private readonly o: Options) {
    this.name = o.sandbox ? ('zarinpal-sandbox' as const) : ('zarinpal' as const);
    this.base = `https://${o.sandbox ? 'sandbox' : 'payment'}.zarinpal.com/pg`;
  }

  private async post(url: string, body: Json, headers: Record<string, string> = {}): Promise<Json> {
    try {
      const res = await (this.o.fetch ?? fetch)(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      // a «no» comes with an error status and a code in the body
      return obj(await res.json());
    } catch (cause) {
      throw new ProviderError(this.name, 'no answer', true, { cause });
    }
  }
  private async payment(what: 'request' | 'verify', body: Json) {
    const a = await this.post(`${this.base}/v4/payment/${what}.json`, {
      merchant_id: this.o.merchantId,
      // rials, their default, and what refunds are in: one unit everywhere
      currency: 'IRR',
      ...body,
    });
    const data = obj(a.data);
    return { data, code: data.code ?? obj(a.errors).code };
  }

  async start({ id, amountToman, description }: Parameters<PaymentProvider['start']>[0]) {
    const { data, code } = await this.payment('request', {
      amount: amountToman * 10,
      description,
      callback_url: new URL(`/business/pay/${id}/back`, this.o.webUrl).href,
    });
    if (code !== PAID || typeof data.authority !== 'string')
      throw new ProviderError(this.name, `request refused, code ${String(code)}`, false);
    return {
      reference: data.authority,
      url: `${this.base}/StartPay/${encodeURIComponent(data.authority)}`,
    };
  }

  async verify({ reference, amountToman, result }: Parameters<PaymentProvider['verify']>[0]) {
    if (result?.Status === 'NOK') return null;
    const { data, code } = await this.payment('verify', {
      amount: amountToman * 10,
      authority: reference,
    });
    if ((code === PAID || code === PAID_AND_ASKED_BEFORE) && data.ref_id)
      return { receipt: String(data.ref_id) };
    if (NOT_PAID.includes(Number(code))) return null;
    throw new ProviderError(this.name, `verify not understood, code ${String(code)}`, true);
  }

  private graphql(query: string, variables: Json) {
    return this.post(
      GRAPHQL,
      { query, variables },
      { authorization: `Bearer ${this.o.accessToken}` },
    );
  }

  async refund({ receipt, amountToman }: Parameters<PaymentProvider['refund']>[0]) {
    if (this.o.sandbox) return { reference: 'sandbox' }; // they have no sandbox for this
    const amount = amountToman * 10;
    let sessionId: unknown;
    try {
      const a = await this.graphql(
        `query Session($terminal_id: ID!, $reference_id: String) {
          Session(terminal_id: $terminal_id, reference_id: $reference_id) { id amount }
        }`,
        { terminal_id: this.o.terminalId, reference_id: receipt },
      );
      const rows = obj(a.data).Session;
      const [row, more] = Array.isArray(rows) ? rows : [];
      if (!row || more || Number(obj(row).amount) !== amount)
        throw new Error('not exactly one transaction with this amount');
      sessionId = obj(row).id;
      if (!sessionId) throw new Error('transaction without an id');
    } catch (cause) {
      throw new RefundNotSent('the transaction was not found', { cause });
    }
    const a = await this.graphql(
      `mutation AddRefund($session_id: ID!, $amount: BigInteger!, $description: String,
          $method: InstantPayoutActionTypeEnum, $reason: RefundReasonEnum) {
        resource: AddRefund(session_id: $session_id, amount: $amount, description: $description,
            method: $method, reason: $reason) {
          id
          timeline { refund_status }
        }
      }`,
      {
        session_id: sessionId,
        amount,
        description: 'کمپین تأیید نشد',
        method: 'CARD',
        reason: 'OTHER',
      },
    );
    const r = obj(obj(a.data).resource);
    const status = obj(r.timeline).refund_status;
    if (!r.id || status === 'FAILED')
      throw new ProviderError(this.name, 'refund not confirmed', false);
    return { reference: String(r.id) };
  }
}
