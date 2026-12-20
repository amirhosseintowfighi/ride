import { assertNotProduction } from '../lib/devGuard';
import { ProviderNotImplementedError } from './errors';

export interface SentMessage {
  kind: 'otp' | 'sms' | 'push';
  to: string;
  body: string;
  at: Date;
}

export interface NotificationProvider {
  readonly name: string;
  sendOtp(phoneE164: string, code: string): Promise<void>;
  sendSms(phoneE164: string, text: string): Promise<void>;
  /** push is stubbed in v1 (no FCM dependency, PLAN R5) */
  sendPush(userId: string, title: string, body: string): Promise<void>;
}

/**
 * MOCK: keeps messages in memory and logs them. The dev-only `/dev/otp` endpoint (M1) reads
 * `lastOtp`. Config validation refuses this provider when NODE_ENV=production.
 */
export class MockNotificationProvider implements NotificationProvider {
  readonly name = 'mock';
  readonly outbox: SentMessage[] = [];
  constructor(
    private readonly log: (msg: string) => void = () => {},
    nodeEnv: string | undefined = process.env.NODE_ENV,
  ) {
    // Exposes OTP codes (logs + lastOtp). Defence in depth on top of config validation.
    assertNotProduction('MockNotificationProvider', nodeEnv);
  }

  async sendOtp(phoneE164: string, code: string) {
    this.outbox.push({ kind: 'otp', to: phoneE164, body: code, at: new Date() });
    this.log(`[mock-sms] OTP for ${phoneE164}: ${code}`);
  }
  async sendSms(phoneE164: string, text: string) {
    this.outbox.push({ kind: 'sms', to: phoneE164, body: text, at: new Date() });
    this.log(`[mock-sms] to ${phoneE164}: ${text}`);
  }
  async sendPush(userId: string, title: string, body: string) {
    this.outbox.push({ kind: 'push', to: userId, body: `${title}: ${body}`, at: new Date() });
  }
  lastOtp(phoneE164: string): string | undefined {
    return this.outbox.findLast((m) => m.kind === 'otp' && m.to === phoneE164)?.body;
  }
}

/** Kavenegar verify-lookup (template) API — implemented in M1 behind this interface. */
export class KavenegarNotificationProvider implements NotificationProvider {
  readonly name = 'kavenegar';
  constructor(_apiKey: string, _otpTemplate: string) {
    throw new ProviderNotImplementedError('notification:kavenegar', 'M1');
  }
  sendOtp(): Promise<void> {
    throw new ProviderNotImplementedError('notification:kavenegar', 'M1');
  }
  sendSms(): Promise<void> {
    throw new ProviderNotImplementedError('notification:kavenegar', 'M1');
  }
  sendPush(): Promise<void> {
    throw new ProviderNotImplementedError('notification:kavenegar', 'M1');
  }
}
