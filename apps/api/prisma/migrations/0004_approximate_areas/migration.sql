-- A pack region can be an approximate rectangle with no OSM boundary behind it (D-040).
ALTER TABLE "Province" ALTER COLUMN "osmRelationId" DROP NOT NULL;
