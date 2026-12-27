-- M7: the app is free. Subscriptions go, ads and sponsored places come (D-056).

DROP TABLE "PremiumOffer";
DROP TABLE "Checkout";
DROP TYPE "CheckoutStatus";
DROP TABLE "Subscription";
DROP TYPE "SubscriptionStatus";
ALTER TABLE "Route" DROP COLUMN "premium";

-- "premium" on a place was an editorial badge (we were there), not something for sale.
-- It becomes "verified", which now always has a note that says how we know.
ALTER TABLE "Place" DROP CONSTRAINT "Place_premium_needs_note_check";
UPDATE "Place" SET "verified" = true, "verifiedAt" = COALESCE("verifiedAt", "updatedAt") WHERE "premium";
UPDATE "Place" SET "testedNote" = 'پیش از آن‌که یادداشت لازم شود تأیید شده است.'
  WHERE "verified" AND ("testedNote" IS NULL OR length(trim("testedNote")) = 0);
ALTER TABLE "Place" DROP COLUMN "premium";
ALTER TABLE "Place" ADD CONSTRAINT "Place_verified_needs_note_check"
  CHECK (NOT "verified" OR ("testedNote" IS NOT NULL AND length(trim("testedNote")) > 0));

CREATE TABLE "AdPlacement" (
  "slot" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "AdPlacement_pkey" PRIMARY KEY ("slot")
);
INSERT INTO "AdPlacement" ("slot")
  VALUES ('route_detail'), ('place_detail'), ('ride_summary'), ('trips_list'), ('journal');

CREATE TABLE "Ad" (
  "id" UUID NOT NULL,
  "advertiser" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT,
  "url" TEXT NOT NULL,
  "slots" TEXT[],
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Ad_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Ad_dates_check" CHECK ("startsOn" <= "endsOn"),
  CONSTRAINT "Ad_https_check" CHECK ("url" LIKE 'https://%')
);

CREATE TABLE "SponsoredPlace" (
  "placeId" UUID NOT NULL,
  "label" TEXT NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SponsoredPlace_pkey" PRIMARY KEY ("placeId"),
  CONSTRAINT "SponsoredPlace_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SponsoredPlace_dates_check" CHECK ("startsOn" <= "endsOn"),
  CONSTRAINT "SponsoredPlace_label_check" CHECK (length(trim("label")) > 0)
);

CREATE TABLE "AdCount" (
  "day" DATE NOT NULL,
  "slot" TEXT NOT NULL,
  "ref" TEXT NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  "clicks" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "AdCount_pkey" PRIMARY KEY ("day", "slot", "ref")
);
CREATE INDEX "AdCount_ref_idx" ON "AdCount"("ref");
