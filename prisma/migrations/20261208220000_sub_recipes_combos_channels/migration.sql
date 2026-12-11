-- Product: presentación, % objetivo, costo manual y precios por canal
ALTER TABLE "Product" ADD COLUMN     "manualCost" DECIMAL(10,2),
ADD COLUMN     "packUnits" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "priceFrozenStores" DECIMAL(10,2),
ADD COLUMN     "priceMercadoPago" DECIMAL(10,2),
ADD COLUMN     "priceWholesale" DECIMAL(10,2),
ADD COLUMN     "targetMarginPercent" DECIMAL(6,2);

-- RecipeItem: un renglón puede ser un insumo o una sub-receta
ALTER TABLE "RecipeItem" ADD COLUMN     "subRecipeId" TEXT,
ALTER COLUMN "ingredientId" DROP NOT NULL;

-- Las recetas que heredaban una base pasan a usarla como sub-receta.
-- Costo equivalente: antes base.lote × rinde/base.rinde; ahora costo unitario de la base × rinde.
INSERT INTO "RecipeItem" ("id", "recipeId", "subRecipeId", "quantity")
SELECT 'mig_' || md5(r."id" || r."baseRecipeId"), r."id", r."baseRecipeId", r."yieldQty"
FROM "Recipe" r
WHERE r."baseRecipeId" IS NOT NULL;

ALTER TABLE "RecipeItem" ADD CONSTRAINT "RecipeItem_ingredient_xor_subRecipe"
  CHECK (("ingredientId" IS NULL) <> ("subRecipeId" IS NULL));

-- Recipe: la herencia de base queda reemplazada por las sub-recetas
ALTER TABLE "Recipe" DROP CONSTRAINT "Recipe_baseRecipeId_fkey";
DROP INDEX "Recipe_baseRecipeId_idx";
ALTER TABLE "Recipe" DROP COLUMN "baseRecipeId";

-- CreateTable
CREATE TABLE "ProductComponent" (
    "id" TEXT NOT NULL,
    "comboId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "ProductComponent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductComponent_quantity_positive" CHECK ("quantity" > 0)
);

-- CreateIndex
CREATE INDEX "ProductComponent_productId_idx" ON "ProductComponent"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductComponent_comboId_productId_key" ON "ProductComponent"("comboId", "productId");

-- CreateIndex
CREATE INDEX "RecipeItem_subRecipeId_idx" ON "RecipeItem"("subRecipeId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeItem_recipeId_subRecipeId_key" ON "RecipeItem"("recipeId", "subRecipeId");

-- AddForeignKey
ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_comboId_fkey" FOREIGN KEY ("comboId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeItem" ADD CONSTRAINT "RecipeItem_subRecipeId_fkey" FOREIGN KEY ("subRecipeId") REFERENCES "Recipe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
