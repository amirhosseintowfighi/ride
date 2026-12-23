-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('queued', 'running', 'done', 'failed');

-- AlterTable
ALTER TABLE "OfflinePack" ADD COLUMN     "basemapBuild" TEXT,
ADD COLUMN     "osmDataAt" TIMESTAMP(3),
ADD COLUMN     "published" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PlacePhoto" ADD COLUMN     "bytes" INTEGER,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "mediumKey" TEXT,
ADD COLUMN     "moderatedAt" TIMESTAMP(3),
ADD COLUMN     "moderatedBy" UUID,
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "thumbKey" TEXT,
ADD COLUMN     "width" INTEGER;

-- CreateTable
CREATE TABLE "Province" (
    "key" TEXT NOT NULL,
    "osmRelationId" BIGINT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "bbox" DOUBLE PRECISION[],
    "geom" geometry(MultiPolygon, 4326),
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Province_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "osmId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameFa" TEXT,
    "nameEn" TEXT,
    "population" INTEGER,
    "provinceKey" TEXT,
    "point" geometry(Point, 4326),
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("osmId")
);

-- CreateTable
CREATE TABLE "RoadSegment" (
    "osmWayId" BIGINT NOT NULL,
    "highway" TEXT NOT NULL,
    "surface" TEXT NOT NULL,
    "surfaceRaw" TEXT,
    "name" TEXT,
    "nameFa" TEXT,
    "ref" TEXT,
    "maxspeedKmh" INTEGER,
    "oneway" BOOLEAN NOT NULL DEFAULT false,
    "toll" BOOLEAN,
    "motorcycleBanned" BOOLEAN NOT NULL DEFAULT false,
    "geom" geometry(LineString, 4326),
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadSegment_pkey" PRIMARY KEY ("osmWayId")
);

-- CreateTable
CREATE TABLE "OfflinePackFile" (
    "regionKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "sha256" TEXT NOT NULL,

    CONSTRAINT "OfflinePackFile_pkey" PRIMARY KEY ("regionKey","name")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Province_osmRelationId_key" ON "Province"("osmRelationId");

-- CreateIndex
CREATE INDEX "Province_geom_idx" ON "Province" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "Settlement_provinceKey_idx" ON "Settlement"("provinceKey");

-- CreateIndex
CREATE INDEX "Settlement_point_idx" ON "Settlement" USING GIST ("point");

-- CreateIndex
CREATE INDEX "RoadSegment_highway_idx" ON "RoadSegment"("highway");

-- CreateIndex
CREATE INDEX "RoadSegment_geom_idx" ON "RoadSegment" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "Job_status_runAfter_idx" ON "Job"("status", "runAfter");

-- AddForeignKey
ALTER TABLE "OfflinePack" ADD CONSTRAINT "OfflinePack_regionKey_fkey" FOREIGN KEY ("regionKey") REFERENCES "Province"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflinePackFile" ADD CONSTRAINT "OfflinePackFile_regionKey_fkey" FOREIGN KEY ("regionKey") REFERENCES "OfflinePack"("regionKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── integrity rules Prisma can't express ──
ALTER TABLE "RoadSegment" ADD CONSTRAINT "RoadSegment_surface_chk" CHECK ("surface" IN ('paved', 'unpaved', 'unknown'));
ALTER TABLE "RoadSegment" ADD CONSTRAINT "RoadSegment_highway_chk" CHECK ("highway" IN ('motorway','trunk','primary','secondary','tertiary','unclassified','residential','track','unknown'));
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_kind_chk" CHECK ("kind" IN ('city', 'town', 'village', 'hamlet'));
ALTER TABLE "OfflinePackFile" ADD CONSTRAINT "OfflinePackFile_bytes_chk" CHECK ("bytes" > 0);
ALTER TABLE "OfflinePackFile" ADD CONSTRAINT "OfflinePackFile_sha256_chk" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "OfflinePack" ADD CONSTRAINT "OfflinePack_sha256_chk" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
-- a rejected photo always says why (shown to the uploader)
ALTER TABLE "PlacePhoto" ADD CONSTRAINT "PlacePhoto_reject_reason_chk" CHECK ("moderation" <> 'rejected' OR "rejectReason" IS NOT NULL);
