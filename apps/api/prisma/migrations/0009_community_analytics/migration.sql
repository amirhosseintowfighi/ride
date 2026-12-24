-- M6b: hazard moderation trail, ride totals, activity per day, premium checkouts
ALTER TABLE "HazardReport" ADD COLUMN "moderatedAt" TIMESTAMP(3), ADD COLUMN "moderatedBy" UUID;
CREATE INDEX "HazardReport_reporterId_idx" ON "HazardReport"("reporterId");

-- one row per rider and day (Tehran), nothing about what they did
CREATE TABLE "UserDay" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  CONSTRAINT "UserDay_pkey" PRIMARY KEY ("userId", "day")
);
CREATE INDEX "UserDay_day_idx" ON "UserDay"("day");

-- totals of a ride, only from riders who agreed; no position
CREATE TABLE "RideTotal" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  "distanceM" DOUBLE PRECISION NOT NULL,
  "movingS" INTEGER NOT NULL,
  CONSTRAINT "RideTotal_pkey" PRIMARY KEY ("userId", "id")
);
CREATE INDEX "RideTotal_day_idx" ON "RideTotal"("day");

-- a rider took a curated route to the planner; counted once per rider and day
CREATE TABLE "RouteStart" (
  "routeId" UUID NOT NULL REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  CONSTRAINT "RouteStart_pkey" PRIMARY KEY ("routeId", "userId", "day")
);
CREATE INDEX "RouteStart_day_idx" ON "RouteStart"("day");

CREATE TABLE "PremiumOffer" (
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  CONSTRAINT "PremiumOffer_pkey" PRIMARY KEY ("userId", "day")
);

CREATE TYPE "CheckoutStatus" AS ENUM ('open', 'paid', 'failed');
CREATE TABLE "Checkout" (
  "ref" TEXT NOT NULL,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "plan" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "amountRial" INTEGER NOT NULL,
  "status" "CheckoutStatus" NOT NULL DEFAULT 'open',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Checkout_pkey" PRIMARY KEY ("ref")
);
CREATE INDEX "Checkout_userId_idx" ON "Checkout"("userId");
