import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { OTP_LENGTH } from '@ride/shared';

/** Uniformly random numeric code from a CSPRNG. */
export function generateOtpCode(): string {
  return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
}

/**
 * HMAC with a server-side pepper. A 6-digit code has only 10^6 values, so a plain/salted hash
 * would be brute-forced instantly from a DB dump; without the pepper (kept outside the DB) it
 * cannot be. The phone is bound into the MAC so a hash cannot be replayed for another number.
 */
export function hashOtp(pepper: string, phoneE164: string, code: string): string {
  return createHmac('sha256', pepper).update(`${phoneE164}:${code}`).digest('hex');
}

export function verifyOtp(
  pepper: string,
  phoneE164: string,
  code: string,
  expectedHash: string,
): boolean {
  const a = Buffer.from(hashOtp(pepper, phoneE164, code), 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Opaque refresh token: 256 random bits, base64url. Only its SHA-256 is stored. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * OTP rate limits (D-023). Tuned for SMS cost and brute-force resistance:
 * 5 verify attempts per code × at most 5 codes/hour/phone ⇒ ≤25 guesses/hour against 10^6.
 */
export const OTP_LIMITS = {
  requestPerPhoneCooldown: { limit: 1, windowS: 60 },
  requestPerPhoneHour: { limit: 5, windowS: 3600 },
  requestPerIpHour: { limit: 20, windowS: 3600 },
  verifyPerIpHour: { limit: 60, windowS: 3600 },
  attemptsPerCode: 5,
} as const;
