import { randomUUID } from 'node:crypto';
import type { PaymentName } from '@ride/shared';

/**
 * Takes the money for a campaign: `start` gives the page where one pays, and when the payer comes
 * back `verify` asks the provider whether the money is there. A payment that is never verified
 * must be given back by the provider (Zarinpal does that by itself).
 */
export interface PaymentProvider {
  readonly name: PaymentName;
  start(p: {
    id: string;
    amountToman: number;
    description: string;
  }): Promise<{ reference: string; url: string }>;
  /** null = not paid. Throws when that is not known; then it can be asked again. */
  verify(p: {
    reference: string;
    amountToman: number;
    /** what the page of the provider sent back with the payer; null = nobody came back */
    result: Record<string, string> | null;
  }): Promise<{ receipt: string } | null>;
  /**
   * Gives all of it back. `RefundNotSent` = surely nothing happened, so it may be tried again.
   * Any other error = nobody knows, and a second try could pay twice.
   */
  refund(p: { receipt: string; amountToman: number }): Promise<{ reference: string }>;
}

export class RefundNotSent extends Error {
  override name = 'RefundNotSent';
}

/**
 * For development. The «bank» is a page of ours that says that no money moves, and whoever is on
 * it says whether they have paid. Refused in production.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  async start({ id }: { id: string }) {
    return { reference: `mock-${randomUUID()}`, url: `/business/pay/${id}` };
  }
  async verify({ reference, result }: Parameters<PaymentProvider['verify']>[0]) {
    return result?.Status === 'OK' ? { receipt: reference } : null;
  }
  async refund() {
    return { reference: `mock-${randomUUID()}` };
  }
}

/** Nothing can be bought; staff can still set a mark by hand. */
export class NoPaymentProvider implements PaymentProvider {
  readonly name = 'none';
  async start(): Promise<never> {
    throw new Error('payments are off');
  }
  async verify() {
    return null;
  }
  async refund(): Promise<never> {
    throw new RefundNotSent('payments are off');
  }
}
