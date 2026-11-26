import { Cookie, CupSoda, PackageOpen, Sandwich, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ProductDTO } from "@/types";

// Los productos no tienen foto: el ícono se deduce de la categoría.
export function productIcon(category: string | null): LucideIcon {
  const c = (category ?? "").toLowerCase();
  if (/dulce|postre|torta/.test(c)) return Cookie;
  if (/bebida|gaseosa|agua|jugo|cerveza/.test(c)) return CupSoda;
  if (/combo|pack|promo/.test(c)) return PackageOpen;
  if (/salad|sandwich|empanada|pan/.test(c)) return Sandwich;
  return UtensilsCrossed;
}

export type StockLevel = "inactive" | "recipe" | "out" | "low" | "ok";

// Un producto con receta se elabora a pedido: no lleva stock de producto terminado,
// descuenta insumos al venderse.
export const isMadeToOrder = (p: ProductDTO) => p.recipeId !== null;

// Tope de unidades por línea de venta (coincide con el máximo que valida el pedido).
const MADE_TO_ORDER_LIMIT = 999;

export const saleLimitOf = (p: ProductDTO) => (isMadeToOrder(p) ? MADE_TO_ORDER_LIMIT : p.stock);

export function getStockLevel(p: ProductDTO): StockLevel {
  if (!p.isActive) return "inactive";
  if (isMadeToOrder(p)) return "recipe";
  if (p.stock <= 0) return "out";
  if (p.stock <= p.minStock) return "low";
  return "ok";
}

export const isLowStock = (p: ProductDTO) => ["low", "out"].includes(getStockLevel(p));

const LEVEL_UI: Record<Exclude<StockLevel, "ok">, { label: string; className: string }> = {
  inactive: { label: "Inactivo", className: "border border-fg/50 text-fg/70" },
  recipe: { label: "A pedido", className: "border border-fg/50 text-fg/70" },
  out: { label: "Agotado", className: "bg-fg text-on-primary" },
  low: { label: "Stock bajo", className: "bg-amber text-brown" },
};

export function StockBadge({ level }: { level: StockLevel }) {
  if (level === "ok") return null;
  const { label, className } = LEVEL_UI[level];
  return <span className={cn("badge", className)}>{label}</span>;
}
