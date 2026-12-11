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

  const { id, recipe, components, ...fields } = parsed.data;
  const data = {
    ...fields,
    // Con receta o componentes el costo se calcula; el manual solo vale sin ellos.
    manualCost: recipe || components.length > 0 ? null : fields.manualCost,
  };

  try {
    await prisma.$transaction(async (tx) => {
      // El catálogo define el producto; las cantidades se cargan después en Stock.
      const product = id
        ? await tx.product.update({ where: { id }, data })
        : await tx.product.create({ data });

      if (components.length > 0) {
        if (components.some((c) => c.productId === product.id)) {
          throw new BusinessError("Una promo no puede incluirse a sí misma.");
        }
        const parts = await tx.product.findMany({
          where: { id: { in: components.map((c) => c.productId) } },
          select: { id: true, _count: { select: { components: true } } },
        });
        if (parts.length !== components.length) throw new BusinessError("Algún producto de la promo ya no existe.");
        if (parts.some((p) => p._count.components > 0)) {
          throw new BusinessError("Una promo no puede contener otra promo.");
        }
        const usedInCombos = await tx.productComponent.count({ where: { productId: product.id } });
        if (usedInCombos > 0) throw new BusinessError("Este producto forma parte de una promo: no puede ser promo.");
      }

      await tx.productComponent.deleteMany({ where: { comboId: product.id } });
      if (components.length > 0) {
        await tx.productComponent.createMany({
          data: components.map((c) => ({ comboId: product.id, productId: c.productId, quantity: c.quantity })),
        });
        await tx.recipe.deleteMany({ where: { productId: product.id } });
      } else if (recipe === null) {
        await tx.recipe.deleteMany({ where: { productId: product.id } });
      } else if (recipe) {
        const existing = await tx.recipe.findUnique({ where: { productId: product.id }, select: { id: true } });
        await writeRecipe(tx, {
          id: existing?.id,
          name: product.name,
          yieldQty: recipe.yieldQty,
          productId: product.id,
          items: recipe.items,
        });
      }

      // El costo de este producto puede mover el de las promos que lo incluyen.
      await recalcAutoPrices(tx);
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { ok: false, error: "Ya existe un producto con ese SKU." };
    }
    if (typeof error === "object" && error && "code" in error && error.code === "P2003") {
      return { ok: false, error: "La receta de este producto se usa dentro de otra receta; quítala de allí primero." };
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

  const combo = await prisma.productComponent.count({ where: { comboId: productId } });
  if (combo > 0) return { ok: false, error: "Las promos usan el stock de sus productos; ajusta esos." };

  // La condición evita stock negativo de forma atómica.
  const { count } = await prisma.product.updateMany({
    where: { id: productId, stock: { gte: -delta } },
    data: { stock: { increment: delta } },
  });
  if (count === 0) return { ok: false, error: "Stock insuficiente o producto inexistente." };

  revalidatePath("/");
  return { ok: true };
}
