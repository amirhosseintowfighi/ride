import { describe, expect, it } from 'vitest';
import { MemoryRateLimiter } from '../lib/rateLimiter';
import { can, PERMISSIONS } from './rbac';
import { generateOtpCode, generateRefreshToken, hashOtp, hashRefreshToken, verifyOtp } from './otp';

describe('OTP crypto', () => {
  it('codes are 6 digits', () => {
    for (let i = 0; i < 200; i++) expect(generateOtpCode()).toMatch(/^\d{6}$/);
  });
  it('hash binds the phone and needs the pepper', () => {
    const h = hashOtp('pepper-a', '+989121234567', '123456');
    expect(verifyOtp('pepper-a', '+989121234567', '123456', h)).toBe(true);
    expect(verifyOtp('pepper-a', '+989121234567', '123457', h)).toBe(false);
    expect(verifyOtp('pepper-a', '+989129999999', '123456', h)).toBe(false);
    expect(verifyOtp('pepper-b', '+989121234567', '123456', h)).toBe(false);
    expect(h).not.toContain('123456');
  });
  it('refresh tokens are random and stored only as hashes', () => {
    const a = generateRefreshToken();
    expect(a).not.toBe(generateRefreshToken());
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashRefreshToken(a)).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('MemoryRateLimiter', () => {
  it('allows up to the limit, then reports retry-after, then resets', async () => {
    let t = 0;
    const rl = new MemoryRateLimiter(() => t);
    expect((await rl.hit('k', 2, 60)).allowed).toBe(true);
    expect((await rl.hit('k', 2, 60)).allowed).toBe(true);
    const denied = await rl.hit('k', 2, 60);
    expect(denied).toMatchObject({ allowed: false, retryAfterS: 60 });
    t = 61_000;
    expect((await rl.hit('k', 2, 60)).allowed).toBe(true);
  });
});

describe('RBAC policy', () => {
  it('superadmin can do everything', () => {
    for (const p of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[])
      expect(can('superadmin', p)).toBe(true);
  });
  it('editor writes the catalog; moderator does not', () => {
    expect(can('editor', 'catalog:write')).toBe(true);
    expect(can('moderator', 'catalog:write')).toBe(false);
  });
  it('riders have no admin permissions', () => {
    for (const p of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[])
      expect(can('rider', p)).toBe(false);
  });
  it('all staff can access admin', () => {
    expect(can('moderator', 'admin:access')).toBe(true);
    expect(can('editor', 'admin:access')).toBe(true);
  });
});
