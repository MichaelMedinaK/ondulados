BEGIN;

ALTER TABLE "Product" ADD COLUMN "usesLegacyCosting" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Product" p SET "usesLegacyCosting" = true
WHERE p."autoPrice"
   OR EXISTS (SELECT 1 FROM "Recipe" r WHERE r."productId" = p."id")
   OR EXISTS (SELECT 1 FROM "ProductComponent" c WHERE c."comboId" = p."id");

COMMIT;
