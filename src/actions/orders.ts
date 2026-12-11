"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/authz";
import { TX_OPTIONS } from "@/lib/costing-server";
import { ORDER_STATUSES, ORDER_TRANSITIONS, type OrderStatus } from "@/lib/constants";
import { orderSchema, type OrderInput } from "@/lib/validations";
import type { ActionResult } from "@/types";

class BusinessError extends Error {}

/**
 * Unidades de stock que mueve un conjunto de líneas: las promos se traducen a
 * los productos que las forman (con la composición vigente de la promo).
 */
async function stockMovements(
  tx: Prisma.TransactionClient,
  lines: { productId: string; quantity: number }[],
) {
  const components = await tx.productComponent.findMany({
    where: { comboId: { in: lines.map((l) => l.productId) } },
    include: { product: { select: { name: true } } },
  });
  const moves = new Map<string, { quantity: number; name?: string }>();
  const add = (productId: string, quantity: number, name?: string) => {
    const current = moves.get(productId);
    moves.set(productId, { quantity: (current?.quantity ?? 0) + quantity, name: current?.name ?? name });
  };
  for (const line of lines) {
    const parts = components.filter((c) => c.comboId === line.productId);
    if (parts.length === 0) add(line.productId, line.quantity);
    else for (const c of parts) add(c.productId, c.quantity * line.quantity, c.product.name);
  }
  return moves;
}

export async function createOrder(input: OrderInput): Promise<ActionResult<{ number: number }>> {
  const authz = await authorize("ORDER_CREATE");
  if (!authz.ok) return authz;

  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { items, address, deliveryFee, ...rest } = parsed.data;

  // Unifica líneas repetidas del mismo producto.
  const quantities = new Map<string, number>();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      // Precios siempre desde la DB, nunca desde el cliente.
      const products = await tx.product.findMany({
        where: { id: { in: [...quantities.keys()] }, isActive: true },
      });
      if (products.length !== quantities.size) {
        throw new BusinessError("Hay productos no disponibles en el pedido.");
      }

      let subtotal = new Prisma.Decimal(0);
      const lines = products.map((p) => {
        const quantity = quantities.get(p.id)!;
        const lineTotal = p.price.mul(quantity);
        subtotal = subtotal.add(lineTotal);
        return { productId: p.id, productName: p.name, unitPrice: p.price, quantity, lineTotal };
      });

      // Las ventas descuentan stock de producto terminado; las promos, el de sus productos.
      const names = new Map(lines.map((l) => [l.productId, l.productName]));
      for (const [productId, move] of await stockMovements(tx, lines)) {
        const { count } = await tx.product.updateMany({
          where: { id: productId, stock: { gte: move.quantity } },
          data: { stock: { decrement: move.quantity } },
        });
        if (count === 0) {
          throw new BusinessError(`Stock insuficiente de "${move.name ?? names.get(productId)}".`);
        }
      }

      const fee = new Prisma.Decimal(deliveryFee).toDecimalPlaces(2);
      return tx.order.create({
        data: {
          ...rest,
          subtotal,
          deliveryFee: fee,
          total: subtotal.add(fee),
          createdById: authz.user.id,
          items: { create: lines },
          deliveryAddress: address ? { create: address } : undefined,
        },
        select: { number: true },
      });
    }, TX_OPTIONS);

    revalidatePath("/");
    return { ok: true, data: { number: order.number } };
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function updateOrderStatus(input: {
  orderId: string;
  status: OrderStatus;
}): Promise<ActionResult> {
  const authz = await authorize("ORDER_UPDATE_STATUS");
  if (!authz.ok) return authz;

  const { orderId, status } = input;
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: "Estado inválido." };

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) throw new BusinessError("Pedido no encontrado.");
      if (!ORDER_TRANSITIONS[order.status].includes(status)) {
        throw new BusinessError("Cambio de estado no permitido.");
      }

      // Compara el estado leído para detectar cambios concurrentes.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, status: order.status },
        data: { status },
      });
      if (count === 0) throw new BusinessError("El pedido fue modificado por otro usuario.");

      if (status === "CANCELADO") {
        // Si la promo cambió de composición, se repone según la composición actual.
        for (const [productId, move] of await stockMovements(tx, order.items)) {
          await tx.product.update({
            where: { id: productId },
            data: { stock: { increment: move.quantity } },
          });
        }
      }
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    throw error;
  }

  revalidatePath("/");
  return { ok: true };
}
