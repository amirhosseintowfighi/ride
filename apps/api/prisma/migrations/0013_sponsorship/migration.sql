-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('draft', 'pending_review', 'active', 'paused', 'ended', 'rejected');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('pending', 'paid', 'failed');

-- CreateTable
CREATE TABLE "SponsorshipPackage" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "placement" TEXT NOT NULL DEFAULT 'results',
    "days" INTEGER NOT NULL,
    "priceToman" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SponsorshipPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SponsorshipCampaign" (
    "id" UUID NOT NULL,
    "placeId" UUID,
    "placeName" TEXT NOT NULL,
    "businessId" UUID,
    "packageId" UUID,
    "packageName" TEXT,
    "placement" TEXT NOT NULL DEFAULT 'results',
    "days" INTEGER NOT NULL,
    "priceToman" INTEGER,
    "label" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'draft',
    "reason" TEXT,
    "pausedOn" DATE,
    "regionKey" TEXT NOT NULL DEFAULT '',
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SponsorshipCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SponsorshipPayment" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "amountToman" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "reference" TEXT,
    "receipt" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "SponsorshipPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SponsorshipCaps" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "maxPerAnswer" INTEGER NOT NULL,
    "maxPerRegion" INTEGER NOT NULL,

    CONSTRAINT "SponsorshipCaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessDailyStat" (
    "placeId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "opens" INTEGER NOT NULL DEFAULT 0,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "directions" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BusinessDailyStat_pkey" PRIMARY KEY ("placeId","day")
);

-- CreateIndex
CREATE INDEX "SponsorshipCampaign_placeId_idx" ON "SponsorshipCampaign"("placeId");

-- CreateIndex
CREATE INDEX "SponsorshipCampaign_businessId_idx" ON "SponsorshipCampaign"("businessId");

-- CreateIndex
CREATE INDEX "SponsorshipCampaign_status_createdAt_idx" ON "SponsorshipCampaign"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SponsorshipPayment_campaignId_idx" ON "SponsorshipPayment"("campaignId");

-- AddForeignKey
ALTER TABLE "SponsorshipCampaign" ADD CONSTRAINT "SponsorshipCampaign_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorshipCampaign" ADD CONSTRAINT "SponsorshipCampaign_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorshipCampaign" ADD CONSTRAINT "SponsorshipCampaign_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "SponsorshipPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorshipPayment" ADD CONSTRAINT "SponsorshipPayment_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SponsorshipCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessDailyStat" ADD CONSTRAINT "BusinessDailyStat_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- What staff had marked goes on as a campaign without a business and a price
INSERT INTO "SponsorshipCampaign"
  (id, "placeId", "placeName", days, label, "startsOn", "endsOn", status, "regionKey", "createdAt", "updatedAt")
SELECT gen_random_uuid(), s."placeId", p.name, s."endsOn" - s."startsOn" + 1, s.label, s."startsOn", s."endsOn", 'active',
  COALESCE((SELECT r.key FROM "Province" r WHERE ST_Covers(r.geom, p.point) ORDER BY ST_Area(r.geom), r.key LIMIT 1), ''),
  s."createdAt", s."updatedAt"
FROM "SponsoredPlace" s JOIN "Place" p ON p.id = s."placeId";

-- DropForeignKey
ALTER TABLE "SponsoredPlace" DROP CONSTRAINT "SponsoredPlace_placeId_fkey";

-- DropTable
DROP TABLE "SponsoredPlace";
