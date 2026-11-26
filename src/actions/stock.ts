"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/authz";
import { recalcAutoPrices, TX_OPTIONS } from "@/lib/costing-server";
import { adjustStockSchema, productSchema, type ProductInput } from "@/lib/validations";
import type { ActionResult } from "@/types";

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  const authz = await authorize("STOCK_WRITE");
  if (!authz.ok) return authz;

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { id, stock, ...data } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      // En edición el stock solo cambia con adjustStock.
      const product = id
        ? await tx.product.update({ where: { id }, data })
        : await tx.product.create({ data: { ...data, stock } });

      // Con precio automático manda la receta, no el precio escrito en el formulario.
      if (product.autoPrice) await recalcAutoPrices(tx, [product.id]);
    }, TX_OPTIONS);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { ok: false, error: "Ya existe un producto con ese SKU." };
    }
    throw error;
  }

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
