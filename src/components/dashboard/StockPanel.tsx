"use client";

import { Pencil, Plus, Search, TriangleAlert, Boxes } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { adjustStock } from "@/actions/stock";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { ProductDTO } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { useToast } from "@/components/ui/Toast";
import { getStockLevel, isLowStock, isMadeToOrder, productIcon, StockBadge } from "./product-ui";
import { ProductFormSheet } from "./ProductFormSheet";
import { StockAdjustSheet } from "./StockAdjustSheet";

interface Props {
  products: ProductDTO[];
  canWrite: boolean;
}

export function StockPanel({ products, canWrite }: Props) {
  const [query, setQuery] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [editing, setEditing] = useState<ProductDTO | "new" | null>(null);
  const [adjusting, setAdjusting] = useState<ProductDTO | null>(null);

  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category).filter((c): c is string => !!c))].sort(),
    [products],
  );
  const lowCount = products.filter(isLowStock).length;

  const q = query.trim().toLowerCase();
  const visible = products.filter((p) => {
    if (onlyLow && !isLowStock(p)) return false;
    return !q || [p.name, p.sku, p.category].some((v) => v?.toLowerCase().includes(q));
  });

  return (
    <section className="space-y-4" aria-labelledby="stock-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="stock-title" className="text-2xl font-extrabold">Stock</h2>
        {canWrite && (
          <button className="btn-primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo producto
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-fg/60" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto o SKU"
            className="input pl-10"
            aria-label="Buscar productos"
          />
        </div>
        <button
          type="button"
          aria-pressed={onlyLow}
          onClick={() => setOnlyLow((v) => !v)}
          className={cn("chip justify-center", onlyLow && "chip-active")}
        >
          <TriangleAlert aria-hidden="true" className="h-4 w-4" />
          Stock bajo ({lowCount})
        </button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No hay productos para mostrar"
          description={products.length === 0 ? "Crea el primer producto para empezar." : "Prueba con otra búsqueda o quita el filtro."}
        />
      ) : (
        <>
          {/* Tabla (escritorio): necesita ~900 px libres */}
          <div className="card hidden overflow-x-auto p-0 lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-fg/15 text-xs uppercase tracking-wide text-fg/70">
                <tr>
                  <th scope="col" className="px-4 py-3">Producto</th>
                  <th scope="col" className="px-4 py-3">Precio</th>
                  <th scope="col" className="px-4 py-3">Stock</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  {canWrite && <th scope="col" className="px-4 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-fg/10">
                {visible.map((p) => {
                  const level = getStockLevel(p);
                  const Icon = productIcon(p.category);
                  return (
                    <tr key={p.id} className={cn(level === "low" || level === "out" ? "bg-danger/10" : "", !p.isActive && "opacity-60")}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-fg/10">
                            <Icon aria-hidden="true" className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold">{p.name}</p>
                            <p className="text-xs text-fg/70">{[p.category, p.sku].filter(Boolean).join(" · ") || "Sin categoría"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-base font-bold tabular-nums">
                        {formatCurrency(p.price)}
                        {p.unitCost !== null && (
                          <span className="block text-xs font-semibold text-fg/70">
                            costo {formatCurrency(p.unitCost)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isMadeToOrder(p) ? (
                          <span className="text-sm font-semibold text-fg/70">Según insumos</span>
                        ) : canWrite ? (
                          <InlineStock product={p} onOpenAdjust={() => setAdjusting(p)} />
                        ) : (
                          <span className="text-base font-extrabold tabular-nums">{p.stock} <span className="text-xs font-medium text-fg/70">{p.unit}</span></span>
                        )}
                      </td>
                      <td className="px-4 py-3"><StockBadge level={level} /></td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right">
                          <button className="btn-secondary" onClick={() => setEditing(p)}>
                            <Pencil aria-hidden="true" className="h-4 w-4" />
                            Editar
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tarjetas (móvil y tablet) */}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3 lg:hidden">
            {visible.map((p) => {
              const level = getStockLevel(p);
              const Icon = productIcon(p.category);
              const alert = level === "low" || level === "out";
              return (
                <li key={p.id} className={cn("card space-y-3 border-l-8", alert ? "border-l-danger" : "border-l-transparent", !p.isActive && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fg/10">
                      <Icon aria-hidden="true" className="h-6 w-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold leading-tight">{p.name}</p>
                      <p className="truncate text-xs text-fg/70">{[p.category, p.sku].filter(Boolean).join(" · ") || "Sin categoría"}</p>
                    </div>
                    <p className="shrink-0 text-right">
                      <span className="block text-lg font-extrabold tabular-nums">{formatCurrency(p.price)}</span>
                      {p.unitCost !== null && (
                        <span className="text-xs font-semibold text-fg/70">costo {formatCurrency(p.unitCost)}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isMadeToOrder(p) ? (
                      <span className="text-sm font-semibold text-fg/70">Según insumos</span>
                    ) : canWrite ? (
                      <InlineStock product={p} onOpenAdjust={() => setAdjusting(p)} />
                    ) : (
                      <span className="text-lg font-extrabold tabular-nums">{p.stock} <span className="text-xs font-medium text-fg/70">{p.unit}</span></span>
                    )}
                    <StockBadge level={level} />
                  </div>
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
        </>
      )}

      <ProductFormSheet target={editing} categories={categories} onClose={() => setEditing(null)} />
      <StockAdjustSheet product={adjusting} onClose={() => setAdjusting(null)} />
    </section>
  );
}

// ±1 en un toque; tocar el número abre el ajuste por lote.
function InlineStock({ product, onOpenAdjust }: { product: ProductDTO; onOpenAdjust: () => void }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const change = (delta: 1 | -1) =>
    startTransition(async () => {
      const res = await adjustStock({ productId: product.id, delta });
      if (!res.ok) toast.error(res.error);
    });

  return (
    <QuantityStepper
      value={product.stock}
      label={`stock de ${product.name}`}
      onDecrement={() => change(-1)}
      onIncrement={() => change(1)}
      disableDecrement={product.stock <= 0}
      pending={pending}
      onValueClick={onOpenAdjust}
    />
  );
}
