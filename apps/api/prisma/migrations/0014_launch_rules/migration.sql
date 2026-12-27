-- D-062: launch packages, one table for the limits staff set, proof of ownership, disputes

ALTER TABLE "SponsorshipPackage" ADD COLUMN "launch" BOOLEAN NOT NULL DEFAULT false;
-- the owner's launch prices; staff change them in the admin
INSERT INTO "SponsorshipPackage" (id, name, days, "priceToman", launch, "updatedAt") VALUES
  ('5a0f0000-0000-4000-8000-000000000007', '۷ روزه', 7, 149000, true, now()),
  ('5a0f0000-0000-4000-8000-000000000030', '۳۰ روزه', 30, 490000, true, now()),
  ('5a0f0000-0000-4000-8000-000000000090', '۹۰ روزه', 90, 1190000, true, now());

ALTER TABLE "SponsorshipCaps" RENAME TO "Limits";
ALTER TABLE "Limits" RENAME CONSTRAINT "SponsorshipCaps_pkey" TO "Limits_pkey";
ALTER TABLE "Limits"
  ADD COLUMN "maxInTop3" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "maxOpenClaims" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "visitorPlansPer10Min" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN "visitorPlansPerHour" INTEGER NOT NULL DEFAULT 600;

CREATE TYPE "ClaimProof" AS ENUM ('phone', 'sign', 'licence');
ALTER TABLE "PlaceClaim"
  ADD COLUMN "proof" "ClaimProof",
  ADD COLUMN "proofPhone" TEXT,
  ADD COLUMN "dispute" BOOLEAN NOT NULL DEFAULT false;

-- one open claim per place, whoever asks; the later ones that are open today become disputes
UPDATE "PlaceClaim" c SET dispute = true
WHERE c.status = 'pending' AND c.kind = 'existing' AND EXISTS (
  SELECT 1 FROM "PlaceClaim" o
  WHERE o."placeId" = c."placeId" AND o.status = 'pending' AND o.kind = 'existing'
    AND (o."createdAt", o.id) < (c."createdAt", c.id));
CREATE UNIQUE INDEX "PlaceClaim_one_open_per_place" ON "PlaceClaim"("placeId")
  WHERE status = 'pending' AND kind = 'existing' AND NOT dispute;
