-- M6a: curated routes with heights and photo sizes, reviews with a moderation trail
ALTER TABLE "Route"
  ADD COLUMN "elevGainM" DOUBLE PRECISION,
  ADD COLUMN "minAltitudeM" DOUBLE PRECISION,
  ADD COLUMN "maxAltitudeM" DOUBLE PRECISION,
  ADD COLUMN "maxGradePct" DOUBLE PRECISION;

ALTER TABLE "RoutePhoto"
  ADD COLUMN "thumbKey" TEXT,
  ADD COLUMN "mediumKey" TEXT,
  ADD COLUMN "width" INTEGER,
  ADD COLUMN "height" INTEGER,
  ADD COLUMN "bytes" INTEGER,
  ADD COLUMN "uploadedBy" UUID;

ALTER TABLE "RouteReview" ADD COLUMN "moderatedBy" UUID, ADD COLUMN "rejectReason" TEXT;
ALTER TABLE "PlaceReview" ADD COLUMN "moderatedBy" UUID, ADD COLUMN "rejectReason" TEXT;

-- ── integrity rules Prisma can't express ──
ALTER TABLE "Route" ADD CONSTRAINT "Route_published_needs_line_chk" CHECK ("status" <> 'published' OR "geom" IS NOT NULL);
ALTER TABLE "RouteReview" ADD CONSTRAINT "RouteReview_reject_reason_chk" CHECK ("moderation" <> 'rejected' OR "rejectReason" IS NOT NULL);
ALTER TABLE "PlaceReview" ADD CONSTRAINT "PlaceReview_reject_reason_chk" CHECK ("moderation" <> 'rejected' OR "rejectReason" IS NOT NULL);
