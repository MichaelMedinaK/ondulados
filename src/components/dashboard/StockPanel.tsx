"use client";

import { Boxes, Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { adjustStock } from "@/actions/stock";
import { cn } from "@/lib/cn";
import type { StockItemDTO } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { useToast } from "@/components/ui/Toast";
import { getStockLevel, isLowStock, StockBadge } from "./product-ui";
import { StockAdjustSheet, StockItemFormSheet } from "./StockAdjustSheet";

interface Props {
  items: StockItemDTO[];
  canWrite: boolean;
}

export function StockPanel({ items, canWrite }: Props) {
  const [query, setQuery] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [editing, setEditing] = useState<StockItemDTO | "new" | null>(null);

  const lowCount = items.filter(isLowStock).length;

  const q = query.trim().toLowerCase();
  const visible = items.filter((p) => {
    if (onlyLow && !isLowStock(p)) return false;
    return p.name.toLowerCase().includes(q);
  });

  return (
    <section className="space-y-4" aria-labelledby="stock-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="stock-title" className="text-2xl font-extrabold">Stock</h2>
          <p className="text-sm font-semibold text-fg/70">Cargá las unidades físicas. Los paquetes, categorías y precios se configuran en Catálogo.</p>
        </div>
        {canWrite && (
          <button type="button" className="btn-primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo artículo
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
            placeholder="Buscar artículo"
            className="input pl-10"
            aria-label="Buscar artículos de stock"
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
          title="No hay artículos para mostrar"
          description={items.length === 0 ? "Cargá un artículo por cada tipo de unidad física que quieras controlar." : "Prueba con otra búsqueda o quita el filtro."}
        />
      ) : (
        <>
          {/* Tabla (escritorio): necesita ~900 px libres */}
          <div className="card hidden overflow-x-auto p-0 lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-fg/15 text-xs uppercase tracking-wide text-fg/70">
                <tr>
                  <th scope="col" className="px-4 py-3">Artículo</th>
                  <th scope="col" className="px-4 py-3">Unidades</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  {canWrite && <th scope="col" className="px-4 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-fg/10">
                {visible.map((p) => {
                  const level = getStockLevel(p);
                  return (
                    <tr key={p.id} className={cn(level !== "ok" && "bg-danger/10")}>
                      <td className="px-4 py-3 font-bold">{p.name}</td>
                      <td className="px-4 py-3">
                        {canWrite ? (
                          <InlineStock item={p} onOpenAdjust={() => setAdjusting(p.id)} />
                        ) : (
                          <span className="text-base font-extrabold tabular-nums">{p.stock} u.</span>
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
              const alert = level !== "ok";
              return (
                <li key={p.id} className={cn("card space-y-3 border-l-8", alert ? "border-l-danger" : "border-l-transparent")}>
                  <p className="font-bold leading-tight">{p.name}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {canWrite ? (
                      <InlineStock item={p} onOpenAdjust={() => setAdjusting(p.id)} />
                    ) : (
                      <span className="text-lg font-extrabold tabular-nums">{p.stock} u.</span>
                    )}
                    <StockBadge level={level} />
                  </div>
                  {canWrite && (
                    <button className="btn-secondary w-full" onClick={() => setEditing(p)}>
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                      Editar artículo
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <StockAdjustSheet item={items.find((item) => item.id === adjusting) ?? null} onClose={() => setAdjusting(null)} />
      {editing && <StockItemFormSheet item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

// ±1 en un toque; tocar el número abre el ajuste por lote.
function InlineStock({ item, onOpenAdjust }: { item: StockItemDTO; onOpenAdjust: () => void }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const change = (delta: 1 | -1) =>
    startTransition(async () => {
      const res = await adjustStock({ stockItemId: item.id, delta });
      if (!res.ok) toast.error(res.error);
    });

  return (
    <QuantityStepper
      value={item.stock}
      label={`unidades de ${item.name}`}
      onDecrement={() => change(-1)}
      onIncrement={() => change(1)}
      disableDecrement={item.stock <= 0}
      pending={pending}
      onValueClick={onOpenAdjust}
    />
  );
}
