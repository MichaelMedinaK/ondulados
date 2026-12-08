import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { DEFAULT_PRICING_RULES } from "./constants";
import {
  computeRecipeCost,
  consumptionPerUnit,
  suggestPrice,
  type IngredientCost,
  type PricingRules,
  type RecipeCost,
} from "./costing";

// Capa que une el motor de costeo puro con la base de datos.

type Db = Prisma.TransactionClient | typeof prisma;

// El recálculo de precios recorre todas las recetas dentro de la transacción:
// se amplían los tiempos por defecto (2 s / 5 s), cortos para ese trabajo.
export const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

export const RECIPE_INCLUDE = {
  items: true,
  baseRecipe: { include: { items: true } },
} satisfies Prisma.RecipeInclude;

type RecipeWithItems = Prisma.RecipeGetPayload<{ include: typeof RECIPE_INCLUDE }>;

export class BusinessError extends Error {}

export interface RecipeWrite {
  id?: string;
  name: string;
  yieldQty: number;
  baseRecipeId: string | null;
  productId: string | null;
  items: { ingredientId: string; quantity: number }[];
}

/** Crea o actualiza una receta con sus renglones; debe correr dentro de una transacción. */
export async function writeRecipe(tx: Prisma.TransactionClient, input: RecipeWrite) {
  const { id, items, baseRecipeId, productId, ...data } = input;

  if (!baseRecipeId && items.length === 0) {
    throw new BusinessError("Agrega al menos un insumo o elige una receta base.");
  }
  if (baseRecipeId && !productId) {
    throw new BusinessError("Una receta base no puede heredar de otra.");
  }

  if (baseRecipeId) {
    if (baseRecipeId === id) throw new BusinessError("Una receta no puede ser su propia base.");
    const base = await tx.recipe.findUnique({
      where: { id: baseRecipeId },
      select: { baseRecipeId: true },
    });
    if (!base) throw new BusinessError("La receta base seleccionada no existe.");
    if (base.baseRecipeId) throw new BusinessError("La receta base no puede heredar de otra.");
  }

  const recipe = id
    ? await tx.recipe.update({ where: { id }, data: { ...data, baseRecipeId, productId } })
    : await tx.recipe.create({ data: { ...data, baseRecipeId, productId } });

  await tx.recipeItem.deleteMany({ where: { recipeId: recipe.id } });
  if (items.length > 0) {
    await tx.recipeItem.createMany({
      data: items.map((i) => ({
        recipeId: recipe.id,
        ingredientId: i.ingredientId,
        quantity: new Prisma.Decimal(i.quantity),
      })),
    });
  }
  return recipe;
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

export async function loadPricingRules(db: Db = prisma): Promise<PricingRules> {
  const row = await db.pricingSettings.findUnique({ where: { id: "default" } });
  if (!row) return { ...DEFAULT_PRICING_RULES };
  return {
    markupPercent: row.markupPercent.toNumber(),
    wastePercent: row.wastePercent.toNumber(),
    roundTo: row.roundTo,
  };
}

export function costOfRecipe(recipe: RecipeWithItems, ingredients: Map<string, IngredientCost>): RecipeCost {
  return computeRecipeCost(
    {
      yieldQty: recipe.yieldQty,
      items: recipe.items.map((i) => ({ ingredientId: i.ingredientId, quantity: i.quantity.toNumber() })),
      base: recipe.baseRecipe && {
        yieldQty: recipe.baseRecipe.yieldQty,
        items: recipe.baseRecipe.items.map((i) => ({
          ingredientId: i.ingredientId,
          quantity: i.quantity.toNumber(),
        })),
      },
    },
    ingredients,
  );
}

/**
 * Reescribe el precio de los productos con precio automático a partir de su receta.
 * Se dispara ante cualquier cambio que mueva el costo: insumos, recetas o pautas.
 */
export async function recalcAutoPrices(db: Db = prisma, productIds?: string[]) {
  const [ingredients, rules] = await Promise.all([loadIngredientCosts(db), loadPricingRules(db)]);

  const recipes = await db.recipe.findMany({
    where: {
      product: { is: { autoPrice: true, ...(productIds ? { id: { in: productIds } } : {}) } },
    },
    include: RECIPE_INCLUDE,
  });

  for (const recipe of recipes) {
    const { unitCost } = costOfRecipe(recipe, ingredients);
    const price = new Prisma.Decimal(suggestPrice(unitCost, rules)).toDecimalPlaces(2);
    await db.product.update({ where: { id: recipe.productId! }, data: { price } });
  }
  return recipes.length;
}

export interface IngredientUsage {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
}

/**
 * Insumos que consume un conjunto de líneas de venta. Los productos sin receta
 * no aparecen: esos siguen descontando stock de producto terminado.
 */
export async function ingredientUsageFor(
  db: Db,
  lines: { productId: string; quantity: number }[],
): Promise<{ usage: IngredientUsage[]; productIdsWithRecipe: Set<string> }> {
  const recipes = await db.recipe.findMany({
    where: { productId: { in: lines.map((l) => l.productId) } },
    include: RECIPE_INCLUDE,
  });
  if (recipes.length === 0) return { usage: [], productIdsWithRecipe: new Set() };

  const ingredients = await loadIngredientCosts(db);
  const totals = new Map<string, IngredientUsage>();

  for (const recipe of recipes) {
    const sold = lines.find((l) => l.productId === recipe.productId)?.quantity ?? 0;
    for (const [ingredientId, info] of consumptionPerUnit(costOfRecipe(recipe, ingredients))) {
      const current = totals.get(ingredientId);
      totals.set(ingredientId, {
        ingredientId,
        name: info.name,
        unit: info.unit,
        quantity: (current?.quantity ?? 0) + info.quantity * sold,
      });
    }
  }

  return {
    usage: [...totals.values()],
    productIdsWithRecipe: new Set(recipes.map((r) => r.productId!)),
  };
}
