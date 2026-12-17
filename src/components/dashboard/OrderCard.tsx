"use client";

import { Ban, Clock, MapPin, MessageCircle, Phone, StickyNote } from "lucide-react";
import { useState, useTransition } from "react";
import { updateOrderStatus } from "@/actions/orders";
import { cn } from "@/lib/cn";
import {
  ACTIVE_ORDER_STATUSES,
  ORDER_LATE_MINUTES,
  ORDER_STATUS_LABEL,
  ORDER_TRANSITIONS,
  ORDER_WARN_MINUTES,
  PAYMENT_METHOD_LABEL,
  type OrderStatus,
} from "@/lib/constants";
import { elapsedMinutes, formatCurrency, formatElapsed, formatTime } from "@/lib/format";
import { formatRequestedDelivery, orderWhatsappLink } from "@/lib/whatsapp";
import type { OrderDTO } from "@/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { ORDER_STATUS_UI, OrderStatusBadge, PAYMENT_ICON } from "./order-ui";

const ADVANCE_LABEL: Partial<Record<OrderStatus, string>> = {
  EN_PREPARACION: "Pasar a preparación",
  LISTO: "Marcar como listo",
  FINALIZADO: "Finalizar pedido",
};

interface Props {
  order: OrderDTO;
  canUpdate: boolean;
  now: number | null;
}

export function OrderCard({ order: o, canUpdate, now }: Props) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const next = ORDER_TRANSITIONS[o.status];
  const advanceTo = next.find((s) => s !== "CANCELADO");
  const canCancel = next.includes("CANCELADO");
  const isActive = ACTIVE_ORDER_STATUSES.includes(o.status);
  const PaymentIcon = o.paymentMethod ? PAYMENT_ICON[o.paymentMethod] : null;
  const AdvanceIcon = advanceTo ? ORDER_STATUS_UI[advanceTo].icon : null;
  const address = o.address;
  const whatsapp = o.isWeb ? orderWhatsappLink(o) : null;

  const change = (status: OrderStatus) =>
    startTransition(async () => {
      const res = await updateOrderStatus({ orderId: o.id, status });
      if (!res.ok) return toast.error(res.error);
      toast.success(`Pedido #${o.number}: ${ORDER_STATUS_LABEL[status]}`);
      setConfirmCancel(false);
    });

  const minutes = now === null ? null : elapsedMinutes(o.createdAt, now);
  const delayTone =
    !isActive || minutes === null
      ? "bg-fg/10 text-fg"
      : minutes >= ORDER_LATE_MINUTES
        ? "bg-fg text-bg"
        : minutes >= ORDER_WARN_MINUTES
          ? "bg-amber text-brown"
          : "bg-fg/10 text-fg";

  return (
    <li className={cn("card space-y-3 border-l-8", ORDER_STATUS_UI[o.status].accent)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">#{o.number}</p>
          <p className="truncate font-bold">{o.customerName}</p>
          {o.isWeb && <span className="text-xs font-semibold text-fg/70">Pedido web</span>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <OrderStatusBadge status={o.status} />
          <span className={cn("badge", delayTone)} title={`Ingresó a las ${formatTime(o.createdAt)}`}>
            <Clock aria-hidden="true" className="h-3.5 w-3.5" />
            {isActive ? (minutes === null ? formatTime(o.createdAt) : formatElapsed(minutes)) : formatTime(o.createdAt)}
          </span>
        </div>
      </div>

      <ul className="space-y-0.5 text-sm">
        {o.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-2">
            <span className="min-w-0 truncate"><span className="font-extrabold">{i.quantity}×</span> {i.productName}</span>
          </li>
        ))}
      </ul>

      {address ? (
        <div className="space-y-1 rounded-lg border-2 border-fg/15 px-3 py-2 text-sm">
          <p className="flex items-start gap-2 font-semibold">
            <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {address.street} {address.streetNumber}
              {address.apartment && `, depto ${address.apartment}`}
              {address.city && ` (${address.city})`}
              {o.deliveryZone && ` · ${o.deliveryZone}`}
            </span>
          </p>
          {o.requestedDelivery && (
            <p className="flex items-center gap-2 text-fg/80">
              <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
              Entrega solicitada: {formatRequestedDelivery(o.requestedDelivery)}
            </p>
          )}
          {address.notes && (
            <p className="flex items-start gap-2 text-fg/80">
              <StickyNote aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{address.notes}</span>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1 rounded-lg border border-border/10 px-3 py-2 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
            {o.deliveryZone ? `Delivery: ${o.deliveryZone}` : "Retiro en local"}
          </p>
        </div>
      )}

      {whatsapp ? (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full">
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
          WhatsApp {o.customerPhone}
        </a>
      ) : o.customerPhone && (
        <a href={`tel:${o.customerPhone}`} className="flex min-h-11 items-center gap-2 font-semibold underline underline-offset-2">
          <Phone aria-hidden="true" className="h-4 w-4" />
          {o.customerPhone}
        </a>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-fg/80">
          {PaymentIcon && <PaymentIcon aria-hidden="true" className="h-4 w-4" />}
          {o.paymentMethod ? PAYMENT_METHOD_LABEL[o.paymentMethod] : "Pago a coordinar"}
        </span>
        <span className="text-right">
          <span className="block text-xl font-extrabold tabular-nums">{formatCurrency(o.total)}</span>
          {o.deliveryFee > 0 && <span className="block text-xs text-fg/70">incluye envío {formatCurrency(o.deliveryFee)}</span>}
          {o.deliveryZone && <span className="block text-xs text-fg/70">productos · envío a confirmar</span>}
        </span>
      </div>

      {canUpdate && (advanceTo || canCancel) && (
        <div className="flex gap-2 border-t-2 border-fg/15 pt-3">
          {advanceTo && AdvanceIcon && (
            <button type="button" className="btn-primary h-12 flex-1" disabled={pending} onClick={() => change(advanceTo)}>
              {pending ? <Spinner /> : <AdvanceIcon aria-hidden="true" className="h-5 w-5" />}
              {o.isWeb && advanceTo === "EN_PREPARACION" ? "Confirmar y preparar" : ADVANCE_LABEL[advanceTo]}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              className="btn-danger h-12"
              disabled={pending}
              onClick={() => setConfirmCancel(true)}
              aria-label={`Cancelar pedido ${o.number}`}
            >
              <Ban aria-hidden="true" className="h-5 w-5" />
              <span className="sr-only sm:not-sr-only">Cancelar</span>
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title={`Cancelar pedido #${o.number}`}
        description={o.isWeb && o.status === "NUEVO"
          ? "El pedido pasará a Cancelado sin modificar el stock. Esta acción no se puede deshacer."
          : "El pedido pasará a Cancelado y el stock de sus productos se repondrá. Esta acción no se puede deshacer."}
        confirmLabel="Sí, cancelar pedido"
        pending={pending}
        onConfirm={() => change("CANCELADO")}
        onClose={() => setConfirmCancel(false)}
      />
    </li>
  );
}
