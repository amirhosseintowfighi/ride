-- What the phone recorded since the previous fill-up, for calibration (PLAN §4).
ALTER TABLE "FuelLog" ADD COLUMN "recordedKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "recordedL" DOUBLE PRECISION NOT NULL DEFAULT 0;
