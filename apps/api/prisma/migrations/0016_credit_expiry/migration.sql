-- D-064: days left can be used for twelve months. Those from before get twelve months from today.
ALTER TABLE "SponsorshipCampaign" ADD COLUMN "creditExpiresOn" DATE;
UPDATE "SponsorshipCampaign" c SET "creditExpiresOn" = CURRENT_DATE + INTERVAL '12 months'
WHERE c."creditDays" > 0 OR c."creditFrom" IS NOT NULL;
