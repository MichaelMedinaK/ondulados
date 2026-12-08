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

export type StockLevel = "inactive" | "out" | "low" | "ok";

// Todos los productos, con o sin receta, se venden contra su stock de producto terminado.
export const saleLimitOf = (p: ProductDTO) => p.stock;

export function getStockLevel(p: ProductDTO): StockLevel {
  if (!p.isActive) return "inactive";
  if (p.stock <= 0) return "out";
  if (p.stock <= p.minStock) return "low";
  return "ok";
}

export const isLowStock = (p: ProductDTO) => ["low", "out"].includes(getStockLevel(p));

const LEVEL_UI: Record<Exclude<StockLevel, "ok">, { label: string; className: string }> = {
  inactive: { label: "Inactivo", className: "border border-fg/50 text-fg/70" },
  out: { label: "Agotado", className: "bg-fg text-bg" },
  low: { label: "Stock bajo", className: "bg-amber text-brown" },
};

export function StockBadge({ level }: { level: StockLevel }) {
  if (level === "ok") return null;
  const { label, className } = LEVEL_UI[level];
  return <span className={cn("badge", className)}>{label}</span>;
}
