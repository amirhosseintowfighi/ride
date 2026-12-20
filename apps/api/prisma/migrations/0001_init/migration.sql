-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('rider', 'moderator', 'editor', 'superadmin');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'suspended', 'banned');

-- CreateEnum
CREATE TYPE "Moderation" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "DataSource" AS ENUM ('seed', 'osm', 'admin', 'user', 'mock');

-- CreateEnum
CREATE TYPE "ParamSource" AS ENUM ('manufacturer', 'estimate');

-- CreateEnum
CREATE TYPE "RouteStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "HazardType" AS ENUM ('gravel', 'oil', 'construction', 'animals', 'checkpoint', 'closure');

-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('regular', 'super', 'cng', 'diesel');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('trialing', 'active', 'past_due', 'canceled', 'expired');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('private', 'link', 'public');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "phoneE164" TEXT NOT NULL,
    "displayName" TEXT,
    "weightKg" DOUBLE PRECISION,
    "role" "Role" NOT NULL DEFAULT 'rider',
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "statusReason" TEXT,
    "emergencyContacts" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpChallenge" (
    "id" UUID NOT NULL,
    "phoneE164" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "replacedBy" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MotorcycleModel" (
    "id" UUID NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "yearFrom" INTEGER,
    "yearTo" INTEGER,
    "category" TEXT NOT NULL,
    "tankL" DOUBLE PRECISION NOT NULL,
    "reserveFraction" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "massKg" DOUBLE PRECISION NOT NULL,
    "cdA" DOUBLE PRECISION NOT NULL,
    "crrAsphalt" DOUBLE PRECISION NOT NULL,
    "crrUnpaved" DOUBLE PRECISION NOT NULL,
    "etaEngine" DOUBLE PRECISION NOT NULL,
    "etaDrivetrain" DOUBLE PRECISION NOT NULL,
    "auxPowerW" DOUBLE PRECISION NOT NULL DEFAULT 150,
    "idleLph" DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    "paramSource" "ParamSource" NOT NULL DEFAULT 'estimate',
    "specSource" TEXT,
    "notes" TEXT,
    "source" "DataSource" NOT NULL DEFAULT 'seed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MotorcycleModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserMotorcycle" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "modelId" UUID NOT NULL,
    "nickname" TEXT,
    "odometerKm" DOUBLE PRECISION,
    "luggageKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overrides" JSONB NOT NULL DEFAULT '{}',
    "calibrationFactor" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "calibrationN" INTEGER NOT NULL DEFAULT 0,
    "calibrationKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "calibrationSpread" DOUBLE PRECISION,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserMotorcycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FuelLog" (
    "id" UUID NOT NULL,
    "userMotorcycleId" UUID NOT NULL,
    "liters" DOUBLE PRECISION NOT NULL,
    "odometerKm" DOUBLE PRECISION NOT NULL,
    "fullTank" BOOLEAN NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "predictedLiters" DOUBLE PRECISION,
    "rejectedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FuelLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ride" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "userMotorcycleId" UUID,
    "plannedTripId" UUID,
    "title" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "distanceM" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "elapsedS" INTEGER NOT NULL DEFAULT 0,
    "movingS" INTEGER NOT NULL DEFAULT 0,
    "avgKph" DOUBLE PRECISION,
    "maxKph" DOUBLE PRECISION,
    "elevGainM" DOUBLE PRECISION,
    "fuelEstL" DOUBLE PRECISION,
    "fuelEstLowL" DOUBLE PRECISION,
    "fuelEstHighL" DOUBLE PRECISION,
    "geom" geometry(LineString, 4326),
    "visibility" "Visibility" NOT NULL DEFAULT 'private',
    "shareSlug" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RideTrackPoint" (
    "rideId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "t" TIMESTAMP(3) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "alt" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,

    CONSTRAINT "RideTrackPoint_pkey" PRIMARY KEY ("rideId","seq")
);

-- CreateTable
CREATE TABLE "Route" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "geom" geometry(LineString, 4326),
    "distanceM" DOUBLE PRECISION,
    "tags" TEXT[],
    "status" "RouteStatus" NOT NULL DEFAULT 'draft',
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "difficultyAuto" DOUBLE PRECISION,
    "difficultyBreakdown" JSONB,
    "difficultyOverride" DOUBLE PRECISION,
    "seasons" TEXT[],
    "source" "DataSource" NOT NULL DEFAULT 'admin',
    "createdById" UUID,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutePhoto" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "caption" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "moderation" "Moderation" NOT NULL DEFAULT 'approved',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoutePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteReview" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "text" TEXT,
    "photoKey" TEXT,
    "moderation" "Moderation" NOT NULL DEFAULT 'pending',
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RouteReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceCategory" (
    "key" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlaceCategory_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Place" (
    "id" UUID NOT NULL,
    "categoryKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "point" geometry(Point, 4326),
    "address" TEXT,
    "phone" TEXT,
    "openingHours" TEXT,
    "priceRange" INTEGER,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "testedNote" TEXT,
    "source" "DataSource" NOT NULL,
    "osmId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacePhoto" (
    "id" UUID NOT NULL,
    "placeId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "caption" TEXT,
    "uploadedBy" UUID,
    "moderation" "Moderation" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlacePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceReview" (
    "id" UUID NOT NULL,
    "placeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "text" TEXT,
    "photoKey" TEXT,
    "moderation" "Moderation" NOT NULL DEFAULT 'pending',
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaceReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FuelStation" (
    "placeId" UUID NOT NULL,
    "fuelTypes" "FuelType"[],
    "fuelTypesVerifiedAt" TIMESTAMP(3),

    CONSTRAINT "FuelStation_pkey" PRIMARY KEY ("placeId")
);

-- CreateTable
CREATE TABLE "HazardReport" (
    "id" UUID NOT NULL,
    "type" "HazardType" NOT NULL,
    "point" geometry(Point, 4326),
    "headingDeg" DOUBLE PRECISION,
    "audioKey" TEXT,
    "reporterId" UUID NOT NULL,
    "confirms" INTEGER NOT NULL DEFAULT 0,
    "denies" INTEGER NOT NULL DEFAULT 0,
    "moderation" "Moderation" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HazardReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HazardVote" (
    "hazardId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "vote" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HazardVote_pkey" PRIMARY KEY ("hazardId","userId")
);

-- CreateTable
CREATE TABLE "PlannedTrip" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "userMotorcycleId" UUID,
    "title" TEXT,
    "waypoints" JSONB NOT NULL,
    "options" JSONB NOT NULL,
    "planSnapshot" JSONB,
    "pendingLegs" JSONB NOT NULL DEFAULT '[]',
    "shareSlug" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlannedTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeatherSnapshot" (
    "id" UUID NOT NULL,
    "plannedTripId" UUID,
    "provider" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "samples" JSONB NOT NULL,

    CONSTRAINT "WeatherSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "plan" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRef" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfflinePack" (
    "regionKey" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "bbox" DOUBLE PRECISION[],
    "version" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "minZoom" INTEGER NOT NULL,
    "maxZoom" INTEGER NOT NULL,
    "builtAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfflinePack_pkey" PRIMARY KEY ("regionKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phoneE164_key" ON "User"("phoneE164");

-- CreateIndex
CREATE INDEX "OtpChallenge_phoneE164_createdAt_idx" ON "OtpChallenge"("phoneE164", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MotorcycleModel_make_model_yearFrom_key" ON "MotorcycleModel"("make", "model", "yearFrom");

-- CreateIndex
CREATE INDEX "UserMotorcycle_userId_idx" ON "UserMotorcycle"("userId");

-- CreateIndex
CREATE INDEX "FuelLog_userMotorcycleId_at_idx" ON "FuelLog"("userMotorcycleId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "Ride_shareSlug_key" ON "Ride"("shareSlug");

-- CreateIndex
CREATE INDEX "Ride_userId_startedAt_idx" ON "Ride"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "Ride_geom_idx" ON "Ride" USING GIST ("geom");

-- CreateIndex
CREATE UNIQUE INDEX "Route_slug_key" ON "Route"("slug");

-- CreateIndex
CREATE INDEX "Route_status_idx" ON "Route"("status");

-- CreateIndex
CREATE INDEX "Route_geom_idx" ON "Route" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "RoutePhoto_routeId_order_idx" ON "RoutePhoto"("routeId", "order");

-- CreateIndex
CREATE INDEX "RouteReview_moderation_createdAt_idx" ON "RouteReview"("moderation", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RouteReview_routeId_userId_key" ON "RouteReview"("routeId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Place_osmId_key" ON "Place"("osmId");

-- CreateIndex
CREATE INDEX "Place_categoryKey_idx" ON "Place"("categoryKey");

-- CreateIndex
CREATE INDEX "Place_point_idx" ON "Place" USING GIST ("point");

-- CreateIndex
CREATE INDEX "PlacePhoto_placeId_idx" ON "PlacePhoto"("placeId");

-- CreateIndex
CREATE INDEX "PlacePhoto_moderation_createdAt_idx" ON "PlacePhoto"("moderation", "createdAt");

-- CreateIndex
CREATE INDEX "PlaceReview_moderation_createdAt_idx" ON "PlaceReview"("moderation", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlaceReview_placeId_userId_key" ON "PlaceReview"("placeId", "userId");

-- CreateIndex
CREATE INDEX "HazardReport_expiresAt_idx" ON "HazardReport"("expiresAt");

-- CreateIndex
CREATE INDEX "HazardReport_point_idx" ON "HazardReport" USING GIST ("point");

-- CreateIndex
CREATE UNIQUE INDEX "PlannedTrip_shareSlug_key" ON "PlannedTrip"("shareSlug");

-- CreateIndex
CREATE INDEX "PlannedTrip_userId_createdAt_idx" ON "PlannedTrip"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "WeatherSnapshot_plannedTripId_idx" ON "WeatherSnapshot"("plannedTripId");

-- CreateIndex
CREATE INDEX "Subscription_userId_status_idx" ON "Subscription"("userId", "status");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_at_idx" ON "AuditLog"("actorId", "at");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserMotorcycle" ADD CONSTRAINT "UserMotorcycle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserMotorcycle" ADD CONSTRAINT "UserMotorcycle_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "MotorcycleModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_userMotorcycleId_fkey" FOREIGN KEY ("userMotorcycleId") REFERENCES "UserMotorcycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ride" ADD CONSTRAINT "Ride_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ride" ADD CONSTRAINT "Ride_userMotorcycleId_fkey" FOREIGN KEY ("userMotorcycleId") REFERENCES "UserMotorcycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ride" ADD CONSTRAINT "Ride_plannedTripId_fkey" FOREIGN KEY ("plannedTripId") REFERENCES "PlannedTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RideTrackPoint" ADD CONSTRAINT "RideTrackPoint_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "Ride"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutePhoto" ADD CONSTRAINT "RoutePhoto_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteReview" ADD CONSTRAINT "RouteReview_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteReview" ADD CONSTRAINT "RouteReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_categoryKey_fkey" FOREIGN KEY ("categoryKey") REFERENCES "PlaceCategory"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacePhoto" ADD CONSTRAINT "PlacePhoto_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacePhoto" ADD CONSTRAINT "PlacePhoto_uploadedBy_fkey" FOREIGN KEY ("uploadedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceReview" ADD CONSTRAINT "PlaceReview_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceReview" ADD CONSTRAINT "PlaceReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelStation" ADD CONSTRAINT "FuelStation_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HazardReport" ADD CONSTRAINT "HazardReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HazardVote" ADD CONSTRAINT "HazardVote_hazardId_fkey" FOREIGN KEY ("hazardId") REFERENCES "HazardReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HazardVote" ADD CONSTRAINT "HazardVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedTrip" ADD CONSTRAINT "PlannedTrip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedTrip" ADD CONSTRAINT "PlannedTrip_userMotorcycleId_fkey" FOREIGN KEY ("userMotorcycleId") REFERENCES "UserMotorcycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeatherSnapshot" ADD CONSTRAINT "WeatherSnapshot_plannedTripId_fkey" FOREIGN KEY ("plannedTripId") REFERENCES "PlannedTrip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ── Hand-written constraints (Prisma schema cannot express CHECKs) ──
ALTER TABLE "RouteReview" ADD CONSTRAINT "RouteReview_stars_check" CHECK ("stars" BETWEEN 1 AND 5);
ALTER TABLE "PlaceReview" ADD CONSTRAINT "PlaceReview_stars_check" CHECK ("stars" BETWEEN 1 AND 5);
ALTER TABLE "Route" ADD CONSTRAINT "Route_difficultyOverride_check" CHECK ("difficultyOverride" IS NULL OR "difficultyOverride" BETWEEN 1 AND 10);
ALTER TABLE "Route" ADD CONSTRAINT "Route_difficultyAuto_check" CHECK ("difficultyAuto" IS NULL OR "difficultyAuto" BETWEEN 1 AND 10);
ALTER TABLE "Place" ADD CONSTRAINT "Place_priceRange_check" CHECK ("priceRange" IS NULL OR "priceRange" BETWEEN 1 AND 4);
ALTER TABLE "Place" ADD CONSTRAINT "Place_premium_needs_note_check" CHECK (NOT "premium" OR ("testedNote" IS NOT NULL AND length(trim("testedNote")) > 0));
ALTER TABLE "MotorcycleModel" ADD CONSTRAINT "MotorcycleModel_reserve_check" CHECK ("reserveFraction" > 0 AND "reserveFraction" < 0.5);
ALTER TABLE "HazardVote" ADD CONSTRAINT "HazardVote_vote_check" CHECK ("vote" IN (-1, 1));
