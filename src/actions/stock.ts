"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/authz";
import { BusinessError, recalcAutoPrices, TX_OPTIONS, writeRecipe } from "@/lib/costing-server";
import {
  adjustStockSchema,
  productSchema,
  setMinStockSchema,
  type ProductInput,
  type SetMinStockInput,
} from "@/lib/validations";
import type { ActionResult } from "@/types";

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { id, recipe, ...data } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      // El catálogo define el producto; las cantidades se cargan después en Stock.
      const product = id
        ? await tx.product.update({ where: { id }, data })
        : await tx.product.create({ data });

      if (recipe === null) {
        await tx.recipe.deleteMany({ where: { productId: product.id } });
      } else if (recipe) {
        const existing = await tx.recipe.findUnique({ where: { productId: product.id }, select: { id: true } });
        await writeRecipe(tx, {
          id: existing?.id,
          name: product.name,
          yieldQty: recipe.yieldQty,
          baseRecipeId: recipe.baseRecipeId,
          productId: product.id,
          items: recipe.items,
        });
      }

      // Con precio automático manda la receta, no el precio escrito en el formulario.
      if (product.autoPrice) await recalcAutoPrices(tx, [product.id]);
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { ok: false, error: "Ya existe un producto con ese SKU." };
    }
    throw error;
  }

  revalidatePath("/");
  return { ok: true };
}

export async function setMinStock(input: SetMinStockInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = setMinStockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { productId, minStock } = parsed.data;
  const { count } = await prisma.product.updateMany({ where: { id: productId }, data: { minStock } });
  if (count === 0) return { ok: false, error: "El producto no existe." };

  revalidatePath("/");
  return { ok: true };
}

export async function adjustStock(input: { productId: string; delta: number }): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = adjustStockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { productId, delta } = parsed.data;

  // La condición evita stock negativo de forma atómica.
  const { count } = await prisma.product.updateMany({
    where: { id: productId, stock: { gte: -delta } },
    data: { stock: { increment: delta } },
  });
  if (count === 0) return { ok: false, error: "Stock insuficiente o producto inexistente." };

  revalidatePath("/");
  return { ok: true };
}
