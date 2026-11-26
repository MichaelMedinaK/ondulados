"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/authz";
import { ingredientUsageFor, TX_OPTIONS, type IngredientUsage } from "@/lib/costing-server";
import { ORDER_STATUSES, ORDER_TRANSITIONS, type OrderStatus } from "@/lib/constants";
import { orderSchema, type OrderInput } from "@/lib/validations";
import type { ActionResult } from "@/types";

class BusinessError extends Error {}

const toDecimal = (quantity: number) => new Prisma.Decimal(quantity).toDecimalPlaces(3);

// Descuenta (sign -1) o repone (sign 1) los insumos que consume la venta.
async function applyIngredientUsage(
  tx: Prisma.TransactionClient,
  usage: IngredientUsage[],
  sign: 1 | -1,
) {
  for (const item of usage) {
    const quantity = toDecimal(item.quantity);
    if (quantity.isZero()) continue;

    if (sign === 1) {
      await tx.ingredient.update({
        where: { id: item.ingredientId },
        data: { stock: { increment: quantity } },
      });
      continue;
    }

    // La condición evita existencias negativas de forma atómica.
    const { count } = await tx.ingredient.updateMany({
      where: { id: item.ingredientId, stock: { gte: quantity } },
      data: { stock: { decrement: quantity } },
    });
    if (count === 0) {
      throw new BusinessError(
        `No alcanza el insumo "${item.name}": se necesitan ${quantity.toNumber()} ${item.unit}.`,
      );
    }
  }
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

      const { usage, productIdsWithRecipe } = await ingredientUsageFor(tx, lines);

      for (const line of lines) {
        // Los productos con receta descuentan insumos, no producto terminado.
        if (productIdsWithRecipe.has(line.productId)) continue;
        const { count } = await tx.product.updateMany({
          where: { id: line.productId, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (count === 0) throw new BusinessError(`Stock insuficiente de "${line.productName}".`);
      }

      await applyIngredientUsage(tx, usage, -1);

      const fee = new Prisma.Decimal(deliveryFee).toDecimalPlaces(2);
      return tx.order.create({
        data: {
          ...rest,
          subtotal,
          deliveryFee: fee,
          total: subtotal.add(fee),
          createdById: authz.user.id,
          items: { create: lines },
          deliveryAddress: { create: address },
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
        // Se repone con la receta vigente hoy; si cambió, el costeo histórico no se recalcula.
        const { usage, productIdsWithRecipe } = await ingredientUsageFor(tx, order.items);
        for (const item of order.items) {
          if (productIdsWithRecipe.has(item.productId)) continue;
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
        await applyIngredientUsage(tx, usage, 1);
      }
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    throw error;
  }

  revalidatePath("/");
  return { ok: true };
}
