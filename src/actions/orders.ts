"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorize, getCurrentAccess } from "@/lib/authz";
import { BusinessError, TX_OPTIONS } from "@/lib/costing-server";
import { ORDER_STATUSES, ORDER_TRANSITIONS, type OrderStatus } from "@/lib/constants";
import { hasPermission } from "@/lib/permissions";
import { activeMenuProduct, productStockInclude, stockRequirements, type StockedProduct } from "@/lib/stock";
import { isFutureDelivery, orderSchema, webOrderSchema, type OrderInput, type WebOrderInput } from "@/lib/validations";
import type { ActionResult } from "@/types";

function revalidateOrders() {
  revalidatePath("/gestion");
  revalidatePath("/gestion/admin/pedidos");
}

function priceLines(
  products: { id: string; name: string; price: Prisma.Decimal }[],
  quantities: ReadonlyMap<string, number>,
) {
  if (products.length !== quantities.size) throw new BusinessError("Hay productos no disponibles en el pedido.");

  let subtotal = new Prisma.Decimal(0);
  const lines = products.map(({ id, name, price }) => {
    const quantity = quantities.get(id)!;
    const lineTotal = price.mul(quantity);
    subtotal = subtotal.add(lineTotal);
    return { productId: id, productName: name, unitPrice: price, quantity, lineTotal };
  });
  return { subtotal, lines };
}

async function reserveStock(
  tx: Prisma.TransactionClient,
  products: (StockedProduct & { id: string })[],
  quantities: ReadonlyMap<string, number>,
) {
  if (products.length !== quantities.size) throw new BusinessError("Hay productos no disponibles en el pedido.");
  const requirements = stockRequirements(products.map((product) => ({ product, quantity: quantities.get(product.id)! })));
  if (!requirements) throw new BusinessError("Hay productos sin un artículo de stock vinculado.");

  // Mantiene el mismo orden de bloqueo para pedidos con stock compartido.
  const movements = [];
  for (const stockItemId of [...requirements.keys()].sort()) {
    const { source, units } = requirements.get(stockItemId)!;
    const { count } = await tx.stockItem.updateMany({
      where: { id: stockItemId, stock: { gte: units } },
      data: { stock: { decrement: units } },
    });
    if (count === 0) throw new BusinessError(`Stock insuficiente de "${source.name}".`);
    movements.push({ stockItemId, quantity: units });
  }
  return movements;
}

export async function createWebOrder(input: WebOrderInput): Promise<ActionResult<{ number: number; subtotal: number }>> {
  const parsed = webOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { items, delivery, ...customer } = parsed.data;
  if (delivery && !isFutureDelivery(delivery.date, delivery.time)) {
    return { ok: false, error: "Elegí una fecha y hora de entrega futuras (hora argentina)." };
  }
  const quantities = new Map(items.map(({ productId, quantity }) => [productId, quantity]));

  try {
    const products = await prisma.product.findMany({
      where: { id: { in: [...quantities.keys()] }, ...activeMenuProduct },
      select: { id: true, name: true, price: true },
    });
    const { subtotal, lines } = priceLines(products, quantities);
    if (subtotal.gt("9999999999.99")) throw new BusinessError("El importe supera el máximo permitido.");

    const order = await prisma.order.create({
      data: {
        ...customer,
        subtotal,
        total: subtotal,
        items: { create: lines },
        ...(delivery && {
          deliveryZone: delivery.zone,
          deliveryAddress: { create: delivery.address },
          requestedDeliveryDate: new Date(`${delivery.date}T00:00:00Z`),
          requestedDeliveryTime: delivery.time,
        }),
      },
      select: { number: true },
    });
    revalidateOrders();
    return { ok: true, data: { number: order.number, subtotal: subtotal.toNumber() } };
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    throw error;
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
        where: { id: { in: [...quantities.keys()] }, ...activeMenuProduct },
        include: productStockInclude,
      });
      const { subtotal, lines } = priceLines(products, quantities);
      const movements = await reserveStock(tx, products, quantities);

      const fee = new Prisma.Decimal(deliveryFee).toDecimalPlaces(2);
      return tx.order.create({
        data: {
          ...rest,
          subtotal,
          deliveryFee: fee,
          total: subtotal.add(fee),
          createdById: authz.user.id,
          items: { create: lines },
          stockMovements: { create: movements },
          deliveryAddress: address ? { create: address } : undefined,
        },
        select: { number: true },
      });
    }, TX_OPTIONS);

    revalidateOrders();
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
  const authz = await getCurrentAccess();
  if (!authz.ok) return authz;
  const isAdmin = authz.user.role === "ADMIN";
  if (!isAdmin && !hasPermission(authz.user.permissions, "ORDER_UPDATE_STATUS")) {
    return { ok: false, error: "No tienes permisos para realizar esta acción." };
  }

  const { orderId, status } = input;
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: "Estado inválido." };

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, stockMovements: { orderBy: { stockItemId: "asc" } } },
      });
      if (!order) throw new BusinessError("Pedido no encontrado.");
      const isWeb = order.createdById === null;
      if (isWeb && !isAdmin) throw new BusinessError("Solo administración puede actualizar pedidos web.");
      if (!ORDER_TRANSITIONS[order.status].includes(status)) {
        throw new BusinessError("Cambio de estado no permitido.");
      }

      // Compara el estado leído para detectar cambios concurrentes.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, status: order.status },
        data: { status },
      });
      if (count === 0) throw new BusinessError("El pedido fue modificado por otro usuario.");

      if (isWeb && order.status === "NUEVO" && status === "EN_PREPARACION") {
        const quantities = new Map(order.items.map(({ productId, quantity }) => [productId, quantity]));
        const products = await tx.product.findMany({
          where: { id: { in: [...quantities.keys()] }, isActive: true },
          include: productStockInclude,
        });
        const movements = await reserveStock(tx, products, quantities);
        await tx.orderStockMovement.createMany({
          data: movements.map((movement) => ({ ...movement, orderId })),
        });
      }

      if (status === "CANCELADO") {
        if (order.stockMovements.length === 0 && !(isWeb && order.status === "NUEVO")) {
          throw new BusinessError("El pedido no tiene descuentos de stock registrados.");
        }
        for (const { stockItemId, quantity } of order.stockMovements) {
          await tx.stockItem.update({
            where: { id: stockItemId },
            data: { stock: { increment: quantity } },
          });
        }
      }
    }, TX_OPTIONS);
  } catch (error) {
    if (error instanceof BusinessError) return { ok: false, error: error.message };
    throw error;
  }

  revalidateOrders();
  return { ok: true };
}
