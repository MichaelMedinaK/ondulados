BEGIN;

CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stock" BIGINT NOT NULL DEFAULT 0,
    "minStock" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockItem_nonnegative" CHECK ("stock" >= 0 AND "minStock" >= 0)
);

ALTER TABLE "Product" ADD COLUMN "stockItemId" TEXT;
CREATE INDEX "Product_stockItemId_idx" ON "Product"("stockItemId");
ALTER TABLE "Product" ADD CONSTRAINT "Product_stockItemId_fkey"
    FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Conservar el saldo de cada presentación sin asumir qué filas comparten unidades físicas.
INSERT INTO "StockItem" ("id", "name", "stock", "minStock")
SELECT p."id", p."name", p."stock"::BIGINT * p."packUnits", p."minStock"::BIGINT * p."packUnits"
FROM "Product" p
WHERE NOT EXISTS (SELECT 1 FROM "ProductComponent" c WHERE c."comboId" = p."id");

UPDATE "Product" p SET "stockItemId" = p."id"
WHERE EXISTS (SELECT 1 FROM "StockItem" s WHERE s."id" = p."id");

CREATE TABLE "OrderStockMovement" (
    "orderId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "quantity" BIGINT NOT NULL,
    CONSTRAINT "OrderStockMovement_pkey" PRIMARY KEY ("orderId", "stockItemId"),
    CONSTRAINT "OrderStockMovement_orderId_fkey"
        FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrderStockMovement_stockItemId_fkey"
        FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "OrderStockMovement_stockItemId_idx" ON "OrderStockMovement"("stockItemId");

-- Para pedidos anteriores se congela la composición vigente al migrar: no existía un historial de descuentos.
INSERT INTO "OrderStockMovement" ("orderId", "stockItemId", "quantity")
SELECT i."orderId", p."stockItemId",
       SUM(i."quantity"::BIGINT * COALESCE(c."quantity", 1) * p."packUnits")
FROM "OrderItem" i
JOIN "Order" o ON o."id" = i."orderId"
LEFT JOIN "ProductComponent" c ON c."comboId" = i."productId"
JOIN "Product" p ON p."id" = COALESCE(c."productId", i."productId")
WHERE o."status" IN ('RECIBIDO', 'EN_PREPARACION', 'EN_CAMINO')
GROUP BY i."orderId", p."stockItemId";

ALTER TABLE "Product" DROP COLUMN "stock", DROP COLUMN "minStock";

COMMIT;
