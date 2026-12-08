"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize, authorizeAdmin } from "@/lib/authz";
import {
  BusinessError,
  costOfRecipe,
  loadIngredientCosts,
  loadPricingRules,
  recalcAutoPrices,
  RECIPE_INCLUDE,
  TX_OPTIONS,
  writeRecipe,
} from "@/lib/costing-server";
import { suggestPrice } from "@/lib/costing";
import {
  adjustIngredientStockSchema,
  ingredientSchema,
  pricingSettingsSchema,
  recipeSchema,
  type IngredientInput,
  type PricingSettingsInput,
  type RecipeInput,
} from "@/lib/validations";
import type { ActionResult } from "@/types";

function handle(error: unknown): ActionResult {
  if (error instanceof BusinessError) return { ok: false, error: error.message };
  throw error;
}

export async function saveIngredient(input: IngredientInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = ingredientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, stock, ...data } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      // En edición las existencias solo cambian con adjustIngredientStock.
      if (id) await tx.ingredient.update({ where: { id }, data });
      else await tx.ingredient.create({ data: { ...data, stock } });

      // Cambiar el precio del lote mueve el costo de toda receta que lo use.
      await recalcAutoPrices(tx);
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, error: "Ya existe un insumo con ese nombre." };
    }
    throw error;
  }

  revalidatePath("/");
  return { ok: true };
}

export async function deleteIngredient(ingredientId: string): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  try {
    await prisma.ingredient.delete({ where: { id: ingredientId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { ok: false, error: "El insumo se usa en una receta. Quítalo de la receta primero." };
    }
    throw error;
  }

  revalidatePath("/");
  return { ok: true };
}

export async function adjustIngredientStock(input: {
  ingredientId: string;
  delta: number;
}): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = adjustIngredientStockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { ingredientId, delta } = parsed.data;

  // La condición evita existencias negativas de forma atómica.
  const { count } = await prisma.ingredient.updateMany({
    where: { id: ingredientId, stock: { gte: -delta } },
    data: { stock: { increment: delta } },
  });
  if (count === 0) return { ok: false, error: "Stock insuficiente o insumo inexistente." };

  revalidatePath("/");
  return { ok: true };
}

export async function saveRecipe(input: RecipeInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await prisma.$transaction(async (tx) => {
      await writeRecipe(tx, parsed.data);

      // Las variantes que heredan de esta receta también cambian de costo.
      await recalcAutoPrices(tx);
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, error: "Ese producto ya tiene una receta cargada." };
    }
    return handle(error);
  }

  revalidatePath("/");
  return { ok: true };
}

export async function deleteRecipe(recipeId: string): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { _count: { select: { variants: true } } },
  });
  if (!recipe) return { ok: false, error: "Receta no encontrada." };
  if (recipe._count.variants > 0) {
    return { ok: false, error: "Hay recetas que usan esta base. Desvincúlalas primero." };
  }

  await prisma.recipe.delete({ where: { id: recipeId } });
  revalidatePath("/");
  return { ok: true };
}

export async function savePricingSettings(input: PricingSettingsInput): Promise<ActionResult> {
  const authz = await authorizeAdmin();
  if (!authz.ok) return authz;

  const parsed = pricingSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const data = {
    markupPercent: new Prisma.Decimal(parsed.data.markupPercent),
    wastePercent: new Prisma.Decimal(parsed.data.wastePercent),
    roundTo: parsed.data.roundTo,
  };

  await prisma.$transaction(async (tx) => {
    await tx.pricingSettings.upsert({
      where: { id: "default" },
      update: data,
      create: { id: "default", ...data },
    });
    await recalcAutoPrices(tx);
  }, TX_OPTIONS);

  revalidatePath("/admin/parametros");
  revalidatePath("/");
  return { ok: true };
}

/** Lleva el precio de un producto de precio manual al valor sugerido por su receta. */
export async function applySuggestedPrice(productId: string): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  try {
    await prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.findUnique({
        where: { productId },
        include: RECIPE_INCLUDE,
      });
      if (!recipe) throw new BusinessError("El producto no tiene receta cargada.");

      const [ingredients, rules] = await Promise.all([loadIngredientCosts(tx), loadPricingRules(tx)]);
      const { unitCost } = costOfRecipe(recipe, ingredients);
      await tx.product.update({
        where: { id: productId },
        data: { price: new Prisma.Decimal(suggestPrice(unitCost, rules)).toDecimalPlaces(2) },
      });
    }, TX_OPTIONS);
  } catch (error) {
    return handle(error);
  }

  revalidatePath("/");
  return { ok: true };
}
