import type { LatLon } from '@ride/shared';
import { z } from 'zod';
import { ProviderError } from './errors';
import { getJson } from './http';

export interface WeatherQuery {
  location: LatLon;
  /** the time we expect the rider to be there; provider returns the hourly slot containing it */
  at: Date;
}

export interface WeatherSample {
  location: LatLon;
  /** start of the hourly forecast slot used */
  slot: Date;
  tempC: number | null;
  precipMm: number | null;
  precipProbPct: number | null;
  windKph: number | null;
  gustKph: number | null;
  /** direction the wind comes FROM, degrees */
  windFromDeg: number | null;
  visibilityM: number | null;
}

export interface WeatherProvider {
  readonly name: string;
  /** Forecast horizon in hours; queries beyond it get all-null samples rather than guesses. */
  readonly horizonHours: number;
  hourly(queries: WeatherQuery[]): Promise<WeatherSample[]>;
}

export type MockWeatherScenario = 'fair' | 'windy' | 'storm';

const SCENARIOS: Record<MockWeatherScenario, Omit<WeatherSample, 'location' | 'slot'>> = {
  fair: {
    tempC: 18,
    precipMm: 0,
    precipProbPct: 5,
    windKph: 10,
    gustKph: 18,
    windFromDeg: 270,
    visibilityM: 20_000,
  },
  windy: {
    tempC: 12,
    precipMm: 0,
    precipProbPct: 15,
    windKph: 38,
    gustKph: 65,
    windFromDeg: 300,
    visibilityM: 15_000,
  },
  storm: {
    tempC: 2,
    precipMm: 6,
    precipProbPct: 90,
    windKph: 45,
    gustKph: 80,
    windFromDeg: 315,
    visibilityM: 600,
  },
};

const toSlot = (d: Date) => new Date(Math.floor(d.getTime() / 3_600_000) * 3_600_000);

/** MOCK: fixed values per scenario (MOCK_WEATHER_SCENARIO). Used to demo alert UI deterministically. */
export class MockWeatherProvider implements WeatherProvider {
  readonly name = 'mock';
  readonly horizonHours = 72;
  constructor(
    private readonly scenario: MockWeatherScenario = 'fair',
    private readonly now: () => Date = () => new Date(),
  ) {}

  async hourly(queries: WeatherQuery[]): Promise<WeatherSample[]> {
    const limit = this.now().getTime() + this.horizonHours * 3_600_000;
    return queries.map(({ location, at }) => {
      const slot = toSlot(at);
      if (at.getTime() > limit) {
        return {
          location,
          slot,
          tempC: null,
          precipMm: null,
          precipProbPct: null,
          windKph: null,
          gustKph: null,
          windFromDeg: null,
          visibilityM: null,
        };
      }
      return { location, slot, ...SCENARIOS[this.scenario] };
    });
  }
}

const HOUR_MS = 3_600_000;
const EMPTY: Omit<WeatherSample, 'location' | 'slot'> = {
  tempC: null,
  precipMm: null,
  precipProbPct: null,
  windKph: null,
  gustKph: null,
  windFromDeg: null,
  visibilityM: null,
};
const series = z.array(z.number().nullable()).optional();
const forecastSchema = z.object({
  hourly: z.object({
    time: z.array(z.number()),
    temperature_2m: series,
    precipitation: series,
    precipitation_probability: series,
    wind_speed_10m: series,
    wind_gusts_10m: series,
    wind_direction_10m: series,
    visibility: series,
  }),
});
const VARIABLES = Object.keys(forecastSchema.shape.hourly.shape).filter((k) => k !== 'time');

/** Open-Meteo forecast API. The free tier is non-commercial: pre-launch blocker (R4). */
export class OpenMeteoWeatherProvider implements WeatherProvider {
  readonly name = 'open-meteo';
  /** 16 days including today, so 15 full ones ahead */
  readonly horizonHours = 15 * 24;
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async hourly(queries: WeatherQuery[]): Promise<WeatherSample[]> {
    const limit = this.now().getTime() + this.horizonHours * HOUR_MS;
    const known = queries.filter((q) => q.at.getTime() <= limit);
    const answers = known.length ? await this.ask(known) : [];
    return queries.map((q) => {
      const slot = toSlot(q.at);
      const h = answers[known.indexOf(q)]?.hourly;
      const i = h ? h.time.indexOf(slot.getTime() / 1000) : -1;
      if (!h || i === -1) return { location: q.location, slot, ...EMPTY };
      // rain, its probability and gusts describe the hour BEFORE their time, the rest the moment
      return {
        location: q.location,
        slot,
        tempC: h.temperature_2m?.[i] ?? null,
        precipMm: h.precipitation?.[i + 1] ?? null,
        precipProbPct: h.precipitation_probability?.[i + 1] ?? null,
        windKph: h.wind_speed_10m?.[i] ?? null,
        gustKph: h.wind_gusts_10m?.[i + 1] ?? null,
        windFromDeg: h.wind_direction_10m?.[i] ?? null,
        visibilityM: h.visibility?.[i] ?? null,
      };
    });
  }

  private async ask(queries: WeatherQuery[]) {
    const slots = queries.map((q) => toSlot(q.at).getTime());
    const hour = (ms: number) => new Date(ms).toISOString().slice(0, 16);
    const url = new URL('/v1/forecast', this.baseUrl);
    const set = (k: string, v: string) => url.searchParams.set(k, v);
    set('latitude', queries.map((q) => q.location.lat).join(','));
    set('longitude', queries.map((q) => q.location.lon).join(','));
    set('hourly', VARIABLES.join(','));
    set('start_hour', hour(Math.min(...slots)));
    set('end_hour', hour(Math.max(...slots) + HOUR_MS));
    set('timezone', 'GMT');
    set('timeformat', 'unixtime');
    set('wind_speed_unit', 'kmh');
    const answer = await getJson(
      'weather:open-meteo',
      url,
      z.union([z.array(forecastSchema), forecastSchema.transform((one) => [one])]),
      { fetch: this.fetchFn },
    );
    if (answer.length !== queries.length)
      throw new ProviderError('weather:open-meteo', 'wrong number of places', false);
    return answer;
  }
}
