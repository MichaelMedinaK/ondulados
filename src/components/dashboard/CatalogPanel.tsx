"use client";

import { BookOpen, Pencil, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { round2 } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { ProductDTO, StockItemDTO } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { productIcon } from "./product-ui";
import { ProductFormSheet } from "./ProductFormSheet";

interface Props {
  products: ProductDTO[];
  stockItems: StockItemDTO[];
  canWrite: boolean;
}

export function CatalogPanel({ products, stockItems, canWrite }: Props) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<ProductDTO | "new" | null>(null);

  const categories = useMemo(
    () => [...new Set(products.filter((p) => !p.usesLegacyCosting).map((p) => p.category).filter((c): c is string => !!c))].sort(),
    [products],
  );

  const q = query.trim().toLowerCase();
  const menu = products.filter((p) => !p.usesLegacyCosting);
  const legacy = products.filter((p) => p.usesLegacyCosting);
  const matches = (p: ProductDTO) => !q || [p.name, p.sku, p.category].some((v) => v?.toLowerCase().includes(q));
  const visible = menu.filter(matches);

  return (
    <section className="space-y-4" aria-labelledby="catalog-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="catalog-title" className="text-2xl font-extrabold">Catálogo</h2>
          <p className="text-sm font-semibold text-fg/70">
            Armá el menú con sus presentaciones, costos y precios. La disponibilidad se calcula desde Stock;
            las presentaciones que comparten un artículo no tienen existencias independientes.
          </p>
        </div>
        {canWrite && (
          <button className="btn-primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo producto
          </button>
        )}
      </div>

      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-fg/60" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar producto, categoría o SKU"
          className="input pl-10"
          aria-label="Buscar en el catálogo"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No hay productos para mostrar"
          description={menu.length === 0 ? "Creá el primer producto del catálogo para empezar." : "Probá con otra búsqueda."}
          action={menu.length === 0 && canWrite ? (
            <button type="button" className="btn-primary" onClick={() => setEditing("new")}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              Cargar producto
            </button>
          ) : undefined}
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3">
          {visible.map((p) => {
            const Icon = productIcon(p.category);
            return (
              <li key={p.id} className={cn("card space-y-3", !p.isActive && "opacity-60")}>
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fg/10">
                    <Icon aria-hidden="true" className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-tight">{p.name}</p>
                    <p className="truncate text-xs text-fg/70">
                      {[p.category, p.sku, p.unit, `${p.packUnits} u. por presentación`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <p className="shrink-0 text-right">
                    <span className="block text-lg font-extrabold tabular-nums">{formatCurrency(p.price)}</span>
                    {p.manualCost !== null && (
                      <span className="text-xs font-semibold text-fg/70">costo {formatCurrency(p.manualCost)}</span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="badge border border-fg/50 tabular-nums">Presentaciones disponibles: {p.available}</span>
                  {!p.isActive && <span className="badge border border-fg/50 text-fg/70">Fuera del menú</span>}
                </div>
                {p.manualCost !== null && (
                  <p className="text-sm font-semibold">Ganancia por presentación: {formatCurrency(round2(p.price - p.manualCost))}</p>
                )}
                {canWrite && (
                  <button className="btn-secondary w-full" onClick={() => setEditing(p)}>
                    <Pencil aria-hidden="true" className="h-4 w-4" />
                    Editar producto
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canWrite && legacy.length > 0 && (
        <details className="card space-y-3">
          <summary className="cursor-pointer font-bold">Productos anteriores fuera del menú ({legacy.length})</summary>
          <p className="text-sm text-fg/70">Podés convertirlos en presentaciones comunes sin borrar sus datos anteriores.</p>
          <ul className="divide-y divide-fg/15">
            {legacy.filter(matches).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-semibold">{p.name}</span>
                <button type="button" className="btn-secondary" onClick={() => setEditing(p)}>Convertir</button>
              </li>
            ))}
            {!legacy.some(matches) && <li className="py-2 text-sm text-fg/70">No hay productos anteriores que coincidan con la búsqueda.</li>}
          </ul>
        </details>
      )}

      <ProductFormSheet target={editing} categories={categories} stockItems={stockItems} onClose={() => setEditing(null)} />
    </section>
  );
}
