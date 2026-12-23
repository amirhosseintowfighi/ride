ALTER TABLE "Province" ADD COLUMN "roadsImportedAt" TIMESTAMP(3);
-- only a full import (real boundaries) ever filled "RoadSegment"
UPDATE "Province" SET "roadsImportedAt" = "importedAt"
WHERE "osmRelationId" IS NOT NULL AND EXISTS (SELECT 1 FROM "RoadSegment");
