"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize, authorizeAdmin } from "@/lib/authz";
import {
  BusinessError,
  loadPricingRules,
  loadProductCosts,
  recalcAutoPrices,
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
  revalidatePath("/gestion");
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
  revalidatePath("/gestion");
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

  revalidatePath("/gestion");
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
  revalidatePath("/gestion");
  return { ok: true };
}

export async function deleteRecipe(recipeId: string): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { _count: { select: { usedIn: true } } },
  });
  if (!recipe) return { ok: false, error: "Receta no encontrada." };
  if (recipe._count.usedIn > 0) {
    return { ok: false, error: "Otras recetas usan esta como ingrediente. Quítala de ellas primero." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.recipe.delete({ where: { id: recipeId } });
    // El producto que la usaba puede quedar sin costo; los demás no cambian.
    await recalcAutoPrices(tx);
  }, TX_OPTIONS);
  revalidatePath("/");
  revalidatePath("/gestion");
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

  revalidatePath("/gestion/admin/parametros");
  revalidatePath("/");
  revalidatePath("/gestion");
  return { ok: true };
}

/** Lleva el precio de un producto de precio manual a su precio ideal. */
export async function applySuggestedPrice(productId: string): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: productId, usesLegacyCosting: true },
        select: { targetMarginPercent: true },
      });
      if (!product) throw new BusinessError("El producto no usa el costeo anterior.");

      const [costs, rules] = await Promise.all([loadProductCosts(tx), loadPricingRules(tx)]);
      const cost = costs.get(productId);
      if (cost === null || cost === undefined) throw new BusinessError("El producto no tiene costo calculado.");
      const price = suggestPrice(cost, rules, product.targetMarginPercent?.toNumber());
      const { count } = await tx.product.updateMany({
        where: { id: productId, usesLegacyCosting: true },
        data: { price: new Prisma.Decimal(price).toDecimalPlaces(2) },
      });
      if (count === 0) throw new BusinessError("El producto ya no usa el costeo anterior.");
    }, TX_OPTIONS);
  } catch (error) {
    return handle(error);
  }

  revalidatePath("/");
  revalidatePath("/gestion");
  return { ok: true };
}
