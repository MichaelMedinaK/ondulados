import { formatCurrency } from "./format";
import type { OrderDTO } from "@/types";

export function whatsappLink(phone: string | null | undefined, message: string) {
  const number = phone?.trim().replace(/^\+/, "");
  if (!number || !/^[1-9]\d{7,14}$/.test(number)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function formatRequestedDelivery({ date, time }: NonNullable<OrderDTO["requestedDelivery"]>) {
  return `${date.split("-").reverse().join("/")} a las ${time}`;
}

export function orderWhatsappLink(order: Pick<OrderDTO, "customerPhone" | "number" | "items" | "subtotal" | "deliveryZone" | "requestedDelivery">) {
  const message = [
    `¡Hola! Te escribimos de Ondulados por el pedido #${order.number}:`,
    ...order.items.map((item) => `${item.quantity} × ${item.productName} — ${formatCurrency(item.lineTotal)}`),
    `Subtotal de productos: ${formatCurrency(order.subtotal)}.`,
    ...(order.deliveryZone ? [
      ...(order.requestedDelivery ? [`Entrega solicitada: ${formatRequestedDelivery(order.requestedDelivery)}.`] : []),
      "El costo de delivery depende de la zona y está pendiente de confirmación.",
    ] : ["Retiro en el local."]),
    "¿Coordinamos la confirmación?",
  ];
  return whatsappLink(order.customerPhone, message.join("\n"));
}
