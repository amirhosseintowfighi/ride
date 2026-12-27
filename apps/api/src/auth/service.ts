import { randomUUID } from 'node:crypto';
import type { Me, Role, TokenPair } from '@ride/shared';
import type { PrismaClient, User } from '../generated/prisma/client';
import { AppError, forbidden, rateLimited, unauthorized } from '../lib/errors';
import type { RateLimiter } from '../lib/rateLimiter';
import type { NotificationProvider } from '../providers/notification';
import {
  OTP_LIMITS,
  generateOtpCode,
  generateRefreshToken,
  hashOtp,
  hashRefreshToken,
  verifyOtp,
} from './otp';

export interface AccessClaims {
  sub: string;
  role: Role;
}

export interface AuthServiceDeps {
  prisma: PrismaClient;
  notification: NotificationProvider;
  limiter: RateLimiter;
  signAccess: (claims: AccessClaims) => string;
  otpPepper: string;
  otpTtlS: number;
  accessTtlS: number;
  refreshTtlDays: number;
  now?: () => Date;
}

export function toMe(u: User): Me {
  return {
    id: u.id,
    phoneE164: u.phoneE164,
    displayName: u.displayName,
    weightKg: u.weightKg,
    role: u.role,
    emergencyContacts: Array.isArray(u.emergencyContacts)
      ? (u.emergencyContacts as { name: string; phoneE164: string }[])
      : [],
    createdAt: u.createdAt.toISOString(),
  };
}

export function assertActive(u: Pick<User, 'status'>): void {
  if (u.status === 'banned') throw forbidden('account_banned');
  if (u.status === 'suspended') throw forbidden('account_suspended');
}

export class AuthService {
  private readonly now: () => Date;
  constructor(private readonly d: AuthServiceDeps) {
    this.now = d.now ?? (() => new Date());
  }

  private async limit(key: string, rule: { limit: number; windowS: number }) {
    const r = await this.d.limiter.hit(key, rule.limit, rule.windowS);
    if (!r.allowed) throw rateLimited(r.retryAfterS);
  }

  /** Always answers the same way whether or not the phone has an account (no enumeration). */
  async requestOtp(
    phoneE164: string,
    ip: string,
  ): Promise<{ expiresInS: number; resendAfterS: number }> {
    await this.limit(`otp:req:ip:${ip}`, OTP_LIMITS.requestPerIpHour);
    await this.limit(`otp:req:phone:cd:${phoneE164}`, OTP_LIMITS.requestPerPhoneCooldown);
    await this.limit(`otp:req:phone:h:${phoneE164}`, OTP_LIMITS.requestPerPhoneHour);

    const { prisma } = this.d;
    const code = generateOtpCode();
    const now = this.now();
    // Only the newest code is valid.
    await prisma.otpChallenge.updateMany({
      where: { phoneE164, consumed: false },
      data: { consumed: true },
    });
    const challenge = await prisma.otpChallenge.create({
      data: {
        phoneE164,
        codeHash: hashOtp(this.d.otpPepper, phoneE164, code),
        expiresAt: new Date(now.getTime() + this.d.otpTtlS * 1000),
        ip,
      },
    });
    try {
      await this.d.notification.sendOtp(phoneE164, code);
    } catch (e) {
      await prisma.otpChallenge.delete({ where: { id: challenge.id } });
      throw new AppError(502, 'sms_failed', (e as Error).message);
    }
    return { expiresInS: this.d.otpTtlS, resendAfterS: OTP_LIMITS.requestPerPhoneCooldown.windowS };
  }

  /** Proof that somebody holds the phone; a code works once. Says nothing about an account. */
  async checkCode(phoneE164: string, code: string, ip: string): Promise<void> {
    await this.limit(`otp:verify:ip:${ip}`, OTP_LIMITS.verifyPerIpHour);
    const { prisma } = this.d;
    const now = this.now();

    const challenge = await prisma.otpChallenge.findFirst({
      where: { phoneE164, consumed: false, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw new AppError(400, 'code_expired');

    // Count the attempt before comparing, atomically, so parallel guesses cannot exceed the cap.
    const counted = await prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumed: false, attempts: { lt: OTP_LIMITS.attemptsPerCode } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count === 0) {
      await prisma.otpChallenge.update({ where: { id: challenge.id }, data: { consumed: true } });
      throw new AppError(400, 'too_many_attempts');
    }

    if (!verifyOtp(this.d.otpPepper, phoneE164, code, challenge.codeHash)) {
      throw new AppError(400, 'invalid_code');
    }
    const consumed = await prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumed: false },
      data: { consumed: true },
    });
    if (consumed.count === 0) throw new AppError(400, 'code_expired');
  }

  async verifyOtp(phoneE164: string, code: string, ip: string): Promise<TokenPair> {
    await this.checkCode(phoneE164, code, ip);
    const user = await this.d.prisma.user.upsert({
      where: { phoneE164 },
      update: {},
      create: { phoneE164 },
    });
    assertActive(user);
    return this.issue(user, randomUUID());
  }

  private async issue(user: User, familyId: string, replaces?: string): Promise<TokenPair> {
    const refreshToken = generateRefreshToken();
    const created = await this.d.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: new Date(this.now().getTime() + this.d.refreshTtlDays * 86_400_000),
      },
    });
    if (replaces) {
      await this.d.prisma.refreshToken.update({
        where: { id: replaces },
        data: { replacedBy: created.id },
      });
    }
    return {
      accessToken: this.d.signAccess({ sub: user.id, role: user.role }),
      accessExpiresInS: this.d.accessTtlS,
      refreshToken,
      refreshExpiresInS: this.d.refreshTtlDays * 86_400,
      user: toMe(user),
    };
  }

  /**
   * Rotation with reuse detection: every refresh token works exactly once. Presenting one that
   * was already rotated means it leaked (or a client bug) → the whole family is revoked and the
   * rider must sign in again. Clients must single-flight their refresh calls.
   */
  async refresh(token: string): Promise<TokenPair> {
    const { prisma } = this.d;
    const row = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(token) },
      include: { user: true },
    });
    if (!row || row.revokedAt) throw unauthorized('invalid_refresh_token');
    if (row.usedAt) {
      await this.revokeFamily(row.familyId);
      throw unauthorized('refresh_token_reused');
    }
    if (row.expiresAt <= this.now()) throw unauthorized('refresh_token_expired');

    const marked = await prisma.refreshToken.updateMany({
      where: { id: row.id, usedAt: null, revokedAt: null },
      data: { usedAt: this.now() },
    });
    if (marked.count === 0) {
      // lost a race with another refresh of the same token: that is reuse too
      await this.revokeFamily(row.familyId);
      throw unauthorized('refresh_token_reused');
    }
    assertActive(row.user);
    return this.issue(row.user, row.familyId, row.id);
  }

  async logout(token: string): Promise<void> {
    const row = await this.d.prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(token) },
    });
    if (row) await this.revokeFamily(row.familyId);
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.d.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: this.now() },
    });
  }

  /** Used when banning/suspending: all sessions end immediately (access tokens are re-checked per request). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.d.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: this.now() },
    });
  }
}
