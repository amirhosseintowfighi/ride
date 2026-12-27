import { randomUUID } from 'node:crypto';

/**
 * Takes the money for a campaign: `start` gives the page where one pays, and when the payer comes
 * back `verify` asks the provider whether the money is there. A payment that is never verified
 * must be given back by the provider (Zarinpal does that by itself).
 */
export interface PaymentProvider {
  readonly name: 'mock' | 'none';
  start(p: {
    id: string;
    amountToman: number;
    description: string;
  }): Promise<{ reference: string; url: string }>;
  verify(p: {
    reference: string;
    amountToman: number;
    /** what the page of the provider sent back with the payer */
    result: Record<string, string>;
  }): Promise<{ receipt: string } | null>;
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
  async verify({ reference, result }: { reference: string; result: Record<string, string> }) {
    return result.Status === 'OK' ? { receipt: reference } : null;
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
}
