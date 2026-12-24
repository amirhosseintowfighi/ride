import {
  fuelLogsSchema,
  meSchema,
  motorcycleModelSchema,
  otpRequestResponseSchema,
  geocodeAnswerSchema,
  packCatalogSchema,
  reroutedSchema,
  savedTripSchema,
  tokenPairSchema,
  tripPlanSchema,
  tripSummarySchema,
  userMotorcycleSchema,
  type EmergencyContact,
  type FuelLogBody,
  type FuelLogs,
  type Me,
  type MotorcycleModel,
  type GeocodeAnswer,
  type OfflinePack,
  type PlanTripBody,
  type RerouteBody,
  type Rerouted,
  type SavedTrip,
  type TripPlan,
  type TripSummary,
  type UserMotorcycle,
} from '@ride/shared';
import { z } from 'zod';
import type { ApiClient } from './client';

export interface BikeInput {
  modelId: string;
  nickname: string | null;
  luggageKg: number;
  tankOverrideL: number | null;
  odometerKm: number | null;
}

/** Typed endpoints; every response is validated with the shared Zod schema. */
export function createApi(c: ApiClient) {
  const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
  const patch = (body: unknown): RequestInit => ({ method: 'PATCH', body: JSON.stringify(body) });
  return {
    client: c,
    async requestOtp(phoneE164: string) {
      return otpRequestResponseSchema.parse(
        await c.request('/auth/otp/request', post({ phone: phoneE164 }), { auth: false }),
      );
    },
    async verifyOtp(phoneE164: string, code: string) {
      const t = tokenPairSchema.parse(
        await c.request('/auth/otp/verify', post({ phone: phoneE164, code }), { auth: false }),
      );
      await c.setSession(t);
      return t.user;
    },
    async logout(refreshToken: string | null) {
      if (refreshToken)
        await c.request('/auth/logout', post({ refreshToken }), { auth: false }).catch(() => {});
      await c.clearSession();
    },
    async me(): Promise<Me> {
      return meSchema.parse(await c.request('/me'));
    },
    async updateMe(body: {
      displayName?: string | null;
      weightKg?: number | null;
      emergencyContacts?: EmergencyContact[];
    }): Promise<Me> {
      return meSchema.parse(await c.request('/me', patch(body)));
    },
    async models(): Promise<MotorcycleModel[]> {
      return z
        .array(motorcycleModelSchema)
        .parse(await c.request('/motorcycle-models', {}, { auth: false }));
    },
    async packs(): Promise<OfflinePack[]> {
      return packCatalogSchema
        .pick({ packs: true })
        .parse(await c.request('/packs', {}, { auth: false })).packs;
    },
    async bikes(): Promise<UserMotorcycle[]> {
      return z.array(userMotorcycleSchema).parse(await c.request('/me/motorcycles'));
    },
    async addBike(b: BikeInput): Promise<UserMotorcycle> {
      return userMotorcycleSchema.parse(await c.request('/me/motorcycles', post(b)));
    },
    async updateBike(id: string, b: Partial<Omit<BikeInput, 'modelId'>>): Promise<UserMotorcycle> {
      return userMotorcycleSchema.parse(await c.request(`/me/motorcycles/${id}`, patch(b)));
    },
    async fuelLogs(bikeId: string): Promise<FuelLogs> {
      return fuelLogsSchema.parse(await c.request(`/me/motorcycles/${bikeId}/fuel-logs`));
    },
    async putFuelLog(bikeId: string, id: string, body: FuelLogBody): Promise<FuelLogs> {
      return fuelLogsSchema.parse(
        await c.request(`/me/motorcycles/${bikeId}/fuel-logs/${id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        }),
      );
    },
    async deleteFuelLog(bikeId: string, id: string): Promise<FuelLogs> {
      return fuelLogsSchema.parse(
        await c.request(`/me/motorcycles/${bikeId}/fuel-logs/${id}`, { method: 'DELETE' }),
      );
    },
    async planTrip(body: PlanTripBody): Promise<TripPlan> {
      // several outside services work on one plan
      return tripPlanSchema.parse(
        await c.request('/trips/plan', post(body), { timeoutMs: 30_000 }),
      );
    },
    /** a new way to the destination during the ride */
    async reroute(body: RerouteBody): Promise<Rerouted> {
      return reroutedSchema.parse(
        await c.request('/trips/reroute', post(body), { timeoutMs: 20_000 }),
      );
    },
    /** places the maps on the phone don't have */
    async geocode(q: string): Promise<GeocodeAnswer> {
      return geocodeAnswerSchema.parse(await c.request(`/geocode?q=${encodeURIComponent(q)}`));
    },
    async trips(): Promise<TripSummary[]> {
      return z.array(tripSummarySchema).parse(await c.request('/trips'));
    },
    async trip(id: string): Promise<SavedTrip> {
      return savedTripSchema.parse(await c.request(`/trips/${id}`));
    },
    async saveTrip(id: string, body: { planId: string; title: string }): Promise<SavedTrip> {
      return savedTripSchema.parse(
        await c.request(`/trips/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
      );
    },
    async deleteTrip(id: string): Promise<void> {
      await c.request(`/trips/${id}`, { method: 'DELETE' });
    },
    /** returns the slug of the public page */
    async shareTrip(id: string): Promise<string> {
      return z
        .object({ slug: z.string() })
        .parse(await c.request(`/trips/${id}/share`, { method: 'POST' })).slug;
    },
    async unshareTrip(id: string): Promise<void> {
      await c.request(`/trips/${id}/share`, { method: 'DELETE' });
    },
    async deleteBike(id: string): Promise<void> {
      await c.request(`/me/motorcycles/${id}`, { method: 'DELETE' });
    },
  };
}

export type Api = ReturnType<typeof createApi>;
