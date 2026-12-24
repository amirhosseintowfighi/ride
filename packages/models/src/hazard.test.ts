import { describe, expect, it } from 'vitest';
import { HAZARD_TTL_H, hazardExpiry } from './hazard';

const H = 3_600_000;
const T0 = Date.UTC(2026, 4, 1, 5);
const at = (h: number, vote: 1 | -1) => ({ at: T0 + h * H, vote });

describe('how long a hazard stays on the map', () => {
  it('an animal is gone in hours, roadworks stay for days', () => {
    expect(hazardExpiry('animals', T0, [])).toBe(T0 + 2 * H);
    expect(hazardExpiry('construction', T0, [])).toBe(T0 + 7 * 24 * H);
    expect(HAZARD_TTL_H.animals).toBeLessThan(HAZARD_TTL_H.oil);
  });
  it('someone who still sees it starts the time again', () => {
    expect(hazardExpiry('oil', T0, [at(10, 1)])).toBe(T0 + 22 * H);
  });
  it('one «gone» halves what is left, so one mistake or joke does not remove it', () => {
    expect(hazardExpiry('oil', T0, [at(4, -1)])).toBe(T0 + 8 * H);
  });
  it('two «gone» remove it at once', () => {
    expect(hazardExpiry('oil', T0, [at(4, -1), at(5, -1)])).toBe(T0 + 5 * H);
  });
  it('but not against as many who saw it', () => {
    const votes = [at(1, 1), at(2, 1), at(3, -1), at(4, -1)];
    expect(hazardExpiry('oil', T0, votes)).toBeGreaterThan(T0 + 5 * H);
  });
  it('the order of the list does not matter', () => {
    expect(hazardExpiry('oil', T0, [at(5, 1), at(4, -1)])).toBe(
      hazardExpiry('oil', T0, [at(4, -1), at(5, 1)]),
    );
  });
});
