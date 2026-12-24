/**
 * Request/response contracts shared by API, admin and mobile. One source of truth (Zod).
 */
import { z } from 'zod';
import { toLatinDigits } from './digits';
import { iranMobileSchema } from './phone';

export const roleSchema = z.enum(['rider', 'moderator', 'editor', 'superadmin']);
export type Role = z.infer<typeof roleSchema>;
export const STAFF_ROLES = ['moderator', 'editor', 'superadmin'] as const satisfies readonly Role[];

// ── auth ──
export const OTP_LENGTH = 6;

export const otpRequestBodySchema = z.object({ phone: iranMobileSchema });
export const otpRequestResponseSchema = z.object({
  /** seconds until the code expires */
  expiresInS: z.number().int(),
  /** seconds before another code may be requested for this phone */
  resendAfterS: z.number().int(),
});

export const otpCodeSchema = z
  .string()
  .transform((v) => toLatinDigits(v).replace(/\s/g, ''))
  .pipe(z.string().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), 'invalid_code'));

export const otpVerifyBodySchema = z.object({ phone: iranMobileSchema, code: otpCodeSchema });
export const refreshBodySchema = z.object({ refreshToken: z.string().min(20).max(200) });

// ── users ──
export const emergencyContactSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** Iranian mobile only in v1: SOS goes out as SMS over the local network (D-010) */
  phoneE164: iranMobileSchema,
});
export type EmergencyContact = z.infer<typeof emergencyContactSchema>;
export const MAX_EMERGENCY_CONTACTS = 5;

export const meSchema = z.object({
  id: z.string().uuid(),
  phoneE164: z.string(),
  displayName: z.string().nullable(),
  weightKg: z.number().nullable(),
  role: roleSchema,
  emergencyContacts: z.array(z.object({ name: z.string(), phoneE164: z.string() })),
  createdAt: z.string(),
});
export type Me = z.infer<typeof meSchema>;

export const updateMeBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(40).nullable(),
    /** rider body weight; luggage is per bike */
    weightKg: z.number().min(30).max(250).nullable(),
    emergencyContacts: z.array(emergencyContactSchema).max(MAX_EMERGENCY_CONTACTS),
  })
  .partial();

export const tokenPairSchema = z.object({
  accessToken: z.string(),
  accessExpiresInS: z.number().int(),
  refreshToken: z.string(),
  refreshExpiresInS: z.number().int(),
  user: meSchema,
});
export type TokenPair = z.infer<typeof tokenPairSchema>;

// ── motorcycle catalog ──
const motorcycleModelFields = {
  make: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(60),
  yearFrom: z.number().int().min(1970).max(2100),
  yearTo: z.number().int().min(1970).max(2100).nullable(),
  category: z.enum(['adventure', 'dual-sport', 'touring', 'standard', 'other']),
  tankL: z.number().min(3).max(60),
  reserveFraction: z.number().gt(0).lt(0.5),
  massKg: z.number().min(60).max(500),
  massIncludesFuel: z.boolean(),
  cdA: z.number().min(0.2).max(1.5),
  crrAsphalt: z.number().min(0.005).max(0.05),
  crrUnpaved: z.number().min(0.01).max(0.15),
  etaEngine: z.number().min(0.1).max(0.4),
  etaDrivetrain: z.number().min(0.7).max(0.99),
  auxPowerW: z.number().min(0).max(1000),
  idleLph: z.number().min(0).max(3),
  paramSource: z.enum(['manufacturer', 'estimate']),
  specSource: z.string().trim().max(500).nullable(),
  notes: z.string().trim().max(2000).nullable(),
};

export const motorcycleModelSchema = z.object({
  id: z.string().uuid(),
  ...motorcycleModelFields,
  source: z.string(),
});
export type MotorcycleModel = z.infer<typeof motorcycleModelSchema>;

export const createMotorcycleModelBodySchema = z
  .object(motorcycleModelFields)
  .refine((m) => m.yearTo === null || m.yearTo >= m.yearFrom, {
    path: ['yearTo'],
    message: 'yearTo_before_yearFrom',
  });
export type CreateMotorcycleModelBody = z.infer<typeof createMotorcycleModelBodySchema>;
export const updateMotorcycleModelBodySchema = z.object(motorcycleModelFields).partial();

// ── garage ──
export const userMotorcycleSchema = z.object({
  id: z.string().uuid(),
  modelId: z.string().uuid(),
  model: z.object({ make: z.string(), model: z.string(), yearFrom: z.number(), tankL: z.number() }),
  nickname: z.string().nullable(),
  odometerKm: z.number().nullable(),
  luggageKg: z.number(),
  /** null = use the catalog tank size */
  tankOverrideL: z.number().nullable(),
  /** effective tank after override */
  tankL: z.number(),
  /** what the phone needs to estimate the fuel of a ride without a network */
  fuelParams: z.object({
    massKg: z.number(),
    massIncludesFuel: z.boolean(),
    tankL: z.number(),
    reserveFraction: z.number(),
    cdA: z.number(),
    crrAsphalt: z.number(),
    crrUnpaved: z.number(),
    etaEngine: z.number(),
    etaDrivetrain: z.number(),
    auxPowerW: z.number(),
    idleLph: z.number(),
  }),
  calibration: z.object({
    /** personal factor on the model; 1 without any fill-up */
    factor: z.number(),
    /** accepted full-to-full intervals and their kilometres */
    n: z.number().int(),
    km: z.number(),
    spread: z.number().nullable(),
    /** false: too little data, shown as «کالیبره نشده» */
    calibrated: z.boolean(),
  }),
});
export type UserMotorcycle = z.infer<typeof userMotorcycleSchema>;

const garageFields = {
  nickname: z.string().trim().min(1).max(40).nullable(),
  odometerKm: z.number().min(0).max(2_000_000).nullable(),
  luggageKg: z.number().min(0).max(150),
  tankOverrideL: z.number().min(3).max(60).nullable(),
};
export const createUserMotorcycleBodySchema = z.object({
  modelId: z.string().uuid(),
  ...garageFields,
  luggageKg: garageFields.luggageKg.default(0),
  nickname: garageFields.nickname.default(null),
  odometerKm: garageFields.odometerKm.default(null),
  tankOverrideL: garageFields.tankOverrideL.default(null),
});
export const updateUserMotorcycleBodySchema = z.object(garageFields).partial();

// ── fill-ups ──
export const fuelLogBodySchema = z.object({
  liters: z.number().positive().max(60),
  odometerKm: z.number().min(0).max(2_000_000),
  fullTank: z.boolean(),
  at: z.iso.datetime(),
  /** rides recorded on this bike since the fill-up before: kilometres, and litres by the plain model */
  recordedKm: z.number().min(0).max(20_000).default(0),
  recordedL: z.number().min(0).max(2000).default(0),
});
export type FuelLogBody = z.infer<typeof fuelLogBodySchema>;

export const fuelLogSchema = z.object({
  id: z.string().uuid(),
  liters: z.number(),
  odometerKm: z.number(),
  fullTank: z.boolean(),
  at: z.string(),
  /** why this fill-up doesn't count for calibration */
  rejected: z.enum(['odometer', 'implausible']).nullable(),
});
export type FuelLog = z.infer<typeof fuelLogSchema>;
export const fuelLogsSchema = z.object({
  bike: userMotorcycleSchema,
  /** newest first */
  logs: z.array(fuelLogSchema),
});
export type FuelLogs = z.infer<typeof fuelLogsSchema>;

// ── errors ──
export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  retryAfterS: z.number().int().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
