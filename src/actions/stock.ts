"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/authz";
import { BusinessError, TX_OPTIONS } from "@/lib/costing-server";
import {
  adjustStockSchema,
  productSchema,
  stockItemSchema,
  updateStockItemSchema,
  type ProductInput,
  type StockItemInput,
  type UpdateStockItemInput,
} from "@/lib/validations";
import type { ActionResult } from "@/types";

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { id, convertLegacy = false, ...fields } = parsed.data;
  const data = { ...fields, autoPrice: false, usesLegacyCosting: false };

  try {
    await prisma.$transaction(async (tx) => {
      if (!(await tx.stockItem.findUnique({ where: { id: data.stockItemId }, select: { id: true } }))) {
        throw new BusinessError("El artículo de stock seleccionado ya no existe.");
      }
      if (!id) {
        await tx.product.create({ data });
        return;
      }
      // Conserva los vínculos históricos; el producto convertido deja de usarlos para vender.
      const { count } = await tx.product.updateMany({ where: { id, usesLegacyCosting: convertLegacy }, data });
      if (count === 0) throw new BusinessError("El producto cambió o ya no existe. Volvé a abrir el catálogo.");
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { ok: false, error: "Ya existe un producto con ese SKU." };
    }
    throw error;
  }

  revalidatePath("/");
  revalidatePath("/gestion");
  return { ok: true };
}

export async function createStockItem(input: StockItemInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = stockItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { name, stock, minStock } = parsed.data;
  await prisma.stockItem.create({ data: { name, stock: BigInt(stock), minStock: BigInt(minStock) } });

  revalidatePath("/gestion");
  return { ok: true };
}

export async function updateStockItem(input: UpdateStockItemInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = updateStockItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { stockItemId, name, stock, previousStock, minStock } = parsed.data;
  const changesStock = stock !== previousStock;
  const { count } = await prisma.stockItem.updateMany({
    where: { id: stockItemId, stock: changesStock ? BigInt(previousStock) : undefined },
    data: { name, minStock: BigInt(minStock), stock: changesStock ? BigInt(stock) : undefined },
  });

  revalidatePath("/gestion");
  if (count === 0) return { ok: false, error: "El artículo o sus unidades cambiaron. Cerrá el formulario y volvé a abrirlo." };
  return { ok: true };
}

export async function adjustStock(input: { stockItemId: string; delta: number }): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = adjustStockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { stockItemId, delta } = parsed.data;

  // La condición evita stock negativo de forma atómica.
  const { count } = await prisma.stockItem.updateMany({
    where: { id: stockItemId, stock: { gte: BigInt(-delta) } },
    data: { stock: { increment: BigInt(delta) } },
  });
  if (count === 0) return { ok: false, error: "Stock insuficiente o artículo inexistente." };

  revalidatePath("/gestion");
  return { ok: true };
}
