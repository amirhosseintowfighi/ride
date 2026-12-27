-- CreateEnum
CREATE TYPE "BusinessStatus" AS ENUM ('pending', 'approved', 'rejected', 'suspended');

-- CreateEnum
CREATE TYPE "BusinessRole" AS ENUM ('business_owner');

-- CreateEnum
CREATE TYPE "ClaimKind" AS ENUM ('existing', 'new', 'edit');

-- CreateEnum
CREATE TYPE "ClaimPhotoPurpose" AS ENUM ('evidence', 'place');

-- AlterTable
ALTER TABLE "Place" ADD COLUMN     "businessId" UUID;

-- CreateTable
CREATE TABLE "BusinessAccount" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "status" "BusinessStatus" NOT NULL DEFAULT 'pending',
    "statusReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessMember" (
    "userId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "role" "BusinessRole" NOT NULL DEFAULT 'business_owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessMember_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PlaceClaim" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "kind" "ClaimKind" NOT NULL,
    "placeId" UUID,
    "fields" JSONB,
    "evidence" TEXT NOT NULL,
    "status" "Moderation" NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "decidedBy" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaceClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceClaimPhoto" (
    "id" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "purpose" "ClaimPhotoPurpose" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaceClaimPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewReply" (
    "id" UUID NOT NULL,
    "reviewId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "moderation" "Moderation" NOT NULL DEFAULT 'pending',
    "rejectReason" TEXT,
    "moderatedBy" UUID,
    "moderatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessAccount_status_createdAt_idx" ON "BusinessAccount"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BusinessMember_businessId_idx" ON "BusinessMember"("businessId");

-- CreateIndex
CREATE INDEX "PlaceClaim_status_createdAt_idx" ON "PlaceClaim"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PlaceClaim_businessId_createdAt_idx" ON "PlaceClaim"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "PlaceClaim_placeId_idx" ON "PlaceClaim"("placeId");

-- CreateIndex
CREATE INDEX "PlaceClaimPhoto_claimId_idx" ON "PlaceClaimPhoto"("claimId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewReply_reviewId_key" ON "ReviewReply"("reviewId");

-- CreateIndex
CREATE INDEX "ReviewReply_moderation_createdAt_idx" ON "ReviewReply"("moderation", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewReply_businessId_idx" ON "ReviewReply"("businessId");

-- CreateIndex
CREATE INDEX "Place_businessId_idx" ON "Place"("businessId");

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessMember" ADD CONSTRAINT "BusinessMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessMember" ADD CONSTRAINT "BusinessMember_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceClaim" ADD CONSTRAINT "PlaceClaim_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceClaim" ADD CONSTRAINT "PlaceClaim_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaceClaimPhoto" ADD CONSTRAINT "PlaceClaimPhoto_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "PlaceClaim"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewReply" ADD CONSTRAINT "ReviewReply_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "PlaceReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewReply" ADD CONSTRAINT "ReviewReply_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- one open request per business and place
CREATE UNIQUE INDEX "PlaceClaim_one_open" ON "PlaceClaim"("businessId", "placeId") WHERE status = 'pending';
