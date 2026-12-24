import { isCalibrated, type CalibrationUse, type FuelBike } from '@ride/models';
import type { MotorcycleModel, UserMotorcycle } from '../generated/prisma/client';

export type BikeRow = UserMotorcycle & { model: MotorcycleModel };

/** a bigger tank than the catalogue says; null = the standard one */
export function tankOverride(overrides: unknown): number | null {
  const v = (overrides as { tankL?: unknown } | null)?.tankL;
  return typeof v === 'number' ? v : null;
}

export function fuelBike({ model: m, overrides }: BikeRow): FuelBike {
  return {
    massKg: m.massKg,
    massIncludesFuel: m.massIncludesFuel,
    tankL: tankOverride(overrides) ?? m.tankL,
    reserveFraction: m.reserveFraction,
    cdA: m.cdA,
    crrAsphalt: m.crrAsphalt,
    crrUnpaved: m.crrUnpaved,
    etaEngine: m.etaEngine,
    etaDrivetrain: m.etaDrivetrain,
    auxPowerW: m.auxPowerW,
    idleLph: m.idleLph,
  };
}

export const calibrationOf = (b: UserMotorcycle): CalibrationUse => ({
  factor: b.calibrationFactor,
  spread: b.calibrationSpread,
  calibrated: isCalibrated(b.calibrationN, b.calibrationKm),
});
