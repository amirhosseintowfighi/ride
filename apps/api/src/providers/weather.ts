import type { LatLon } from '@ride/shared';
import { ProviderNotImplementedError } from './errors';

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

/** Open-Meteo forecast API — implemented in M3. Free tier is non-commercial: pre-launch blocker (R4). */
export class OpenMeteoWeatherProvider implements WeatherProvider {
  readonly name = 'open-meteo';
  readonly horizonHours = 0;
  constructor(_baseUrl: string) {
    throw new ProviderNotImplementedError('weather:open-meteo', 'M3');
  }
  hourly(): Promise<WeatherSample[]> {
    throw new ProviderNotImplementedError('weather:open-meteo', 'M3');
  }
}
