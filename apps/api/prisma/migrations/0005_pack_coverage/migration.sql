CREATE TYPE "PackCoverageKind" AS ENUM ('province', 'area');
ALTER TABLE "OfflinePack" ADD COLUMN "coverage" "PackCoverageKind";
UPDATE "OfflinePack" o SET "coverage" =
  CASE WHEN p."osmRelationId" IS NULL THEN 'area' ELSE 'province' END::"PackCoverageKind"
FROM "Province" p WHERE p.key = o."regionKey";
-- the foreign key guarantees a province row, so nothing is left null
ALTER TABLE "OfflinePack" ALTER COLUMN "coverage" SET NOT NULL;
