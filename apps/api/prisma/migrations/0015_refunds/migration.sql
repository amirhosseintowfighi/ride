-- D-063: money back for rejected campaigns; owners pause and stop, and keep the days left

CREATE TYPE "RefundStatus" AS ENUM ('due', 'sending', 'done', 'check');
ALTER TABLE "SponsorshipPayment"
  ADD COLUMN "refund" "RefundStatus",
  ADD COLUMN "refundReference" TEXT,
  ADD COLUMN "refundedAt" TIMESTAMP(3);

ALTER TABLE "SponsorshipCampaign"
  ADD COLUMN "pausedByOwner" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "creditDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "creditFrom" UUID;
ALTER TABLE "SponsorshipCampaign" ADD CONSTRAINT "SponsorshipCampaign_creditFrom_fkey"
  FOREIGN KEY ("creditFrom") REFERENCES "SponsorshipCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
