import { randomUUID } from 'node:crypto';
import { ProviderNotImplementedError } from './errors';

export interface CheckoutRequest {
  userId: string;
  plan: string;
  /** Iranian rial, integer */
  amountRial: number;
  callbackUrl: string;
}

export interface Checkout {
  providerRef: string;
  /** where the user is sent to pay */
  redirectUrl: string;
}

export type PaymentVerification =
  | { status: 'paid'; providerRef: string; amountRial: number }
  | { status: 'failed'; providerRef: string; reason: string };

export interface PaymentProvider {
  readonly name: string;
  createCheckout(req: CheckoutRequest): Promise<Checkout>;
  verify(providerRef: string, amountRial: number): Promise<PaymentVerification>;
}

/** STUB (PLAN: live payments out of scope). Never moves money. */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  constructor(private readonly mode: 'succeed' | 'fail' = 'succeed') {}

  async createCheckout(req: CheckoutRequest): Promise<Checkout> {
    const providerRef = `stub_${randomUUID()}`;
    const url = new URL(req.callbackUrl);
    url.searchParams.set('ref', providerRef);
    return { providerRef, redirectUrl: url.toString() };
  }

  async verify(providerRef: string, amountRial: number): Promise<PaymentVerification> {
    return this.mode === 'succeed'
      ? { status: 'paid', providerRef, amountRial }
      : { status: 'failed', providerRef, reason: 'mock_failure' };
  }
}

export class ZarinpalPaymentProvider implements PaymentProvider {
  readonly name = 'zarinpal';
  constructor() {
    throw new ProviderNotImplementedError('payment:zarinpal', 'post-v1');
  }
  createCheckout(): Promise<Checkout> {
    throw new ProviderNotImplementedError('payment:zarinpal', 'post-v1');
  }
  verify(): Promise<PaymentVerification> {
    throw new ProviderNotImplementedError('payment:zarinpal', 'post-v1');
  }
}
