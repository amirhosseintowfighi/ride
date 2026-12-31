import {
  adSchema,
  curatedRouteSchema,
  curatedRouteSummarySchema,
  fuelLogsSchema,
  hazardSchema,
  meSchema,
  motorcycleModelSchema,
  myReviewSchema,
  otpRequestResponseSchema,
  geocodeAnswerSchema,
  packCatalogSchema,
  reroutedSchema,
  reviewListSchema,
  savedTripSchema,
  sponsoredPlaceSchema,
  tokenPairSchema,
  tripPlanSchema,
  tripSummarySchema,
  userMotorcycleSchema,
  type CuratedRoute,
  type CuratedRouteSummary,
  type Ad,
  type AdEvent,
  type AdSlot,
  type EmergencyContact,
  type FuelLogBody,
  type FuelLogs,
  type Hazard,
  type Me,
  type MotorcycleModel,
  type GeocodeAnswer,
  type MyReview,
  type OfflinePack,
  type PlanTripBody,
  type RerouteBody,
  type Rerouted,
  type ReportHazardBody,
  type ReviewBody,
  type ReviewKind,
  type ReviewList,
  type RideTotals,
  type SavedTrip,
  type SponsoredPlace,
  type TripPlan,
  type TripSummary,
  type UserMotorcycle,
} from '@ride/shared';
import { File } from 'expo-file-system';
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
    /** preview builds only: the code of the mock SMS; no server in production has this page */
    async previewCode(phoneE164: string): Promise<string> {
      return z
        .object({ code: z.string() })
        .parse(
          await c.request(`/dev/otp?phone=${encodeURIComponent(phoneE164)}`, {}, { auth: false }),
        ).code;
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
    /** for good, with everything of the rider on the server */
    async deleteAccount(): Promise<void> {
      await c.request('/me', { method: 'DELETE' }, { timeoutMs: 30_000 });
      await c.clearSession();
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
    async curatedRoutes(): Promise<CuratedRouteSummary[]> {
      return z
        .array(curatedRouteSummarySchema)
        .parse(await c.request('/routes', {}, { auth: false }));
    },
    async curatedRoute(id: string): Promise<CuratedRoute> {
      return curatedRouteSchema.parse(await c.request(`/routes/${id}`));
    },
    async reviews(kind: ReviewKind, id: string): Promise<ReviewList> {
      return reviewListSchema.parse(await c.request(`/${kind}/${id}/reviews`, {}, { auth: false }));
    },
    async myReview(kind: ReviewKind, id: string): Promise<MyReview | null> {
      return myReviewSchema.nullable().parse(await c.request(`/${kind}/${id}/review`));
    },
    async saveReview(kind: ReviewKind, id: string, body: ReviewBody): Promise<MyReview> {
      return myReviewSchema.parse(
        await c.request(`/${kind}/${id}/review`, { method: 'PUT', body: JSON.stringify(body) }),
      );
    },
    async saveReviewPhoto(kind: ReviewKind, id: string, file: File): Promise<MyReview> {
      const body = new FormData();
      body.append('file', file as unknown as Blob); // expo's File is a Blob in all but its type
      return myReviewSchema.parse(
        await c.request(
          `/${kind}/${id}/review/photo`,
          { method: 'PUT', body },
          { timeoutMs: 90_000 }, // a few megabytes over a mountain connection
        ),
      );
    },
    async deleteReview(kind: ReviewKind, id: string): Promise<void> {
      await c.request(`/${kind}/${id}/review`, { method: 'DELETE' });
    },
    /** a rider took this route into the planner; only counted */
    async startRoute(id: string): Promise<void> {
      await c.request(`/routes/${id}/start`, { method: 'POST' });
    },
    async hazards(bbox: readonly number[]): Promise<Hazard[]> {
      return z.array(hazardSchema).parse(await c.request(`/hazards?bbox=${bbox.join(',')}`));
    },
    /** repeating is safe; the answer is another report when somebody was first */
    async reportHazard(body: ReportHazardBody): Promise<Hazard> {
      return hazardSchema.parse(await c.request('/hazards', post(body)));
    },
    async voteHazard(id: string, vote: 1 | -1, at: { lat: number; lon: number }): Promise<Hazard> {
      return hazardSchema.parse(
        await c.request(`/hazards/${id}/vote`, {
          method: 'PUT',
          body: JSON.stringify({ vote, ...at }),
        }),
      );
    },
    async hazardVoice(id: string, uri: string): Promise<Hazard> {
      const body = new FormData();
      body.append('file', new File(uri) as unknown as Blob);
      return hazardSchema.parse(
        await c.request(`/hazards/${id}/audio`, { method: 'PUT', body }, { timeoutMs: 60_000 }),
      );
    },
    async deleteHazard(id: string): Promise<void> {
      await c.request(`/hazards/${id}`, { method: 'DELETE' });
    },
    /** the server is told which page it is, nothing about the rider or where they are */
    async ad(slot: AdSlot): Promise<Ad | null> {
      return adSchema.nullable().parse(await c.request(`/ads/${slot}`));
    },
    async adEvent(slot: AdSlot, id: string, event: AdEvent): Promise<void> {
      await c.request(`/ads/${slot}/events`, post({ id, event }));
    },
    async sponsoredPlaces(): Promise<SponsoredPlace[]> {
      return z.array(sponsoredPlaceSchema).parse(await c.request('/sponsored-places'));
    },
    async sponsoredEvent(event: AdEvent, ids: string[]): Promise<void> {
      await c.request('/sponsored-places/events', post({ event, ids }));
    },
    /** «call» on the card of a sponsored place, for the totals its owner sees */
    async placeCalled(id: string): Promise<void> {
      await c.request(`/places/${id}/events`, post({ event: 'call' }));
    },
    async putRideTotals(id: string, body: RideTotals): Promise<void> {
      await c.request(`/me/ride-totals/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    },
    async forgetRideTotals(): Promise<void> {
      await c.request('/me/ride-totals', { method: 'DELETE' });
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
