import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { DEFAULT_PRICING_RULES } from "./constants";
import {
  computeProductCosts,
  RecipeCoster,
  RecipeCycleError,
  suggestPrice,
  type IngredientCost,
  type PricingRules,
  type RecipeItemInput,
  type RecipeNode,
} from "./costing";

// Capa que une el motor de costeo puro con la base de datos.

type Db = Prisma.TransactionClient | typeof prisma;

// El recálculo de precios recorre todas las recetas dentro de la transacción:
// se amplían los tiempos por defecto (2 s / 5 s), cortos para ese trabajo.
export const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

export class BusinessError extends Error {}

export interface RecipeWrite {
  id?: string;
  name: string;
  yieldQty: number;
  productId: string | null;
  items: RecipeItemInput[];
}

export async function loadIngredientCosts(db: Db = prisma) {
  const rows = await db.ingredient.findMany();
  return new Map<string, IngredientCost>(
    rows.map((i) => [
      i.id,
      {
        id: i.id,
        name: i.name,
        unit: i.unit,
        kind: i.kind,
        packSize: i.packSize.toNumber(),
        packPrice: i.packPrice.toNumber(),
      },
    ]),
  );
}

export async function loadRecipeGraph(db: Db = prisma) {
  const rows = await db.recipe.findMany({ include: { items: true } });
  return new Map<string, RecipeNode>(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        name: r.name,
        yieldQty: r.yieldQty,
        items: r.items.map((i) => ({
          ingredientId: i.ingredientId,
          subRecipeId: i.subRecipeId,
          quantity: i.quantity.toNumber(),
        })),
      },
    ]),
  );
}

export async function loadPricingRules(db: Db = prisma): Promise<PricingRules> {
  const row = await db.pricingSettings.findUnique({ where: { id: "default" } });
  if (!row) return { ...DEFAULT_PRICING_RULES };
  return {
    markupPercent: row.markupPercent.toNumber(),
    wastePercent: row.wastePercent.toNumber(),
    roundTo: row.roundTo,
  };
}

export async function loadCoster(db: Db = prisma) {
  const [ingredients, recipes] = await Promise.all([loadIngredientCosts(db), loadRecipeGraph(db)]);
  return { ingredients, recipes, coster: new RecipeCoster(ingredients, recipes) };
}

const PRODUCT_COST_SELECT = {
  id: true,
  manualCost: true,
  recipe: { select: { id: true } },
  components: { select: { productId: true, quantity: true } },
} satisfies Prisma.ProductSelect;

type ProductCostRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_COST_SELECT }>;

export const toProductCostInput = (p: ProductCostRow) => ({
  id: p.id,
  recipeId: p.recipe?.id ?? null,
  manualCost: p.manualCost?.toNumber() ?? null,
  components: p.components,
});

/** Crea o actualiza una receta con sus renglones; debe correr dentro de una transacción. */
export async function writeRecipe(tx: Prisma.TransactionClient, input: RecipeWrite) {
  const { id, items, productId, ...data } = input;

  if (items.length === 0) throw new BusinessError("Agrega al menos un insumo o una receta.");
  if (id && items.some((i) => i.subRecipeId === id)) {
    throw new BusinessError("Una receta no puede usarse a sí misma.");
  }

  // Antes de guardar se verifica que ninguna sub-receta termine usando a esta.
  if (id) {
    const { coster, recipes } = await loadCoster(tx);
    const missing = items.find((i) => i.subRecipeId && !recipes.has(i.subRecipeId));
    if (missing) throw new BusinessError("Una de las recetas elegidas ya no existe.");
    try {
      coster.cost({ yieldQty: data.yieldQty, items }, id);
    } catch (error) {
      if (error instanceof RecipeCycleError) throw new BusinessError(error.message);
      throw error;
    }
  }

  const recipe = id
    ? await tx.recipe.update({ where: { id }, data: { ...data, productId } })
    : await tx.recipe.create({ data: { ...data, productId } });

  await tx.recipeItem.deleteMany({ where: { recipeId: recipe.id } });
  await tx.recipeItem.createMany({
    data: items.map((i) => ({
      recipeId: recipe.id,
      ingredientId: i.ingredientId ?? null,
      subRecipeId: i.subRecipeId ?? null,
      quantity: new Prisma.Decimal(i.quantity),
    })),
  });
  return recipe;
}

/** Costo de producción de cada producto, según receta, componentes o costo manual. */
export async function loadProductCosts(db: Db = prisma) {
  const [{ coster }, products] = await Promise.all([
    loadCoster(db),
    db.product.findMany({ select: PRODUCT_COST_SELECT }),
  ]);
  return computeProductCosts(products.map(toProductCostInput), coster);
}

/**
 * Reescribe el precio de los productos con precio automático a partir de su costo.
 * Se dispara ante cualquier cambio que mueva el costo: insumos, recetas, promos o pautas.
 */
export async function recalcAutoPrices(db: Db = prisma) {
  const [costs, rules, products] = await Promise.all([
    loadProductCosts(db),
    loadPricingRules(db),
    db.product.findMany({
      where: { autoPrice: true, usesLegacyCosting: true },
      select: { id: true, price: true, targetMarginPercent: true },
    }),
  ]);

  let updated = 0;
  for (const p of products) {
    const cost = costs.get(p.id);
    if (cost === null || cost === undefined) continue;
    const price = new Prisma.Decimal(
      suggestPrice(cost, rules, p.targetMarginPercent?.toNumber()),
    ).toDecimalPlaces(2);
    if (price.equals(p.price)) continue;
    const { count } = await db.product.updateMany({
      where: { id: p.id, autoPrice: true, usesLegacyCosting: true },
      data: { price },
    });
    updated += count;
  }
  return updated;
}