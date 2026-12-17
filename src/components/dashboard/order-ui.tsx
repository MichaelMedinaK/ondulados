import { Banknote, ChefHat, CircleCheck, CircleX, CreditCard, Inbox, Landmark, PackageCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { OrderStatus, PaymentMethod } from "@/lib/constants";
import { ORDER_STATUS_LABEL } from "@/lib/constants";
import { cn } from "@/lib/cn";

export const PAYMENT_ICON: Record<PaymentMethod, LucideIcon> = {
  EFECTIVO: Banknote,
  TRANSFERENCIA: Landmark,
  TARJETA: CreditCard,
};

// Cada estado tiene relleno/borde propio, ícono y etiqueta: la paleta no alcanza para distinguirlos solo por color.
export const ORDER_STATUS_UI: Record<OrderStatus, { icon: LucideIcon; badge: string; accent: string }> = {
  NUEVO: {
    icon: Inbox,
    badge: "bg-peach text-brown",
    accent: "border-l-peach",
  },
  EN_PREPARACION: {
    icon: ChefHat,
    badge: "bg-amber text-brown",
    accent: "border-l-amber",
  },
  LISTO: {
    icon: PackageCheck,
    badge: "bg-burgundy text-peach ring-1 ring-peach/50",
    accent: "border-l-fg",
  },
  FINALIZADO: {
    icon: CircleCheck,
    badge: "border-2 border-fg text-fg",
    accent: "border-l-fg/20",
  },
  CANCELADO: {
    icon: CircleX,
    badge: "border border-fg/40 text-fg/60 line-through",
    accent: "border-l-fg/10",
  },
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const { icon: Icon, badge } = ORDER_STATUS_UI[status];
  return (
    <span className={cn("badge", badge, className)}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
