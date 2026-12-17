"use client";

import { ClipboardList, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { BOARD_COLUMNS, type BoardColumnId, type OrderStatus } from "@/lib/constants";
import type { OrderDTO } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { OrderCard } from "./OrderCard";
import { useNow } from "./useNow";

const REFRESH_INTERVAL_MS = 30_000;
const FINISHED_LIMIT = 20;

const statusesOf = (id: BoardColumnId) =>
  BOARD_COLUMNS.find((c) => c.id === id)!.statuses as readonly OrderStatus[];

export function OrdersPanel({ orders, canUpdate, canUpdateWeb = false }: {
  orders: OrderDTO[];
  canUpdate: boolean;
  canUpdateWeb?: boolean;
}) {
  const router = useRouter();
  const now = useNow();
  const [refreshing, startRefresh] = useTransition();

  const columns = BOARD_COLUMNS.map((col) => {
    const items = orders.filter((o) => statusesOf(col.id).includes(o.status));
    return { ...col, items: col.id === "FINALIZADOS" ? items.slice(0, FINISHED_LIMIT) : items, count: items.length };
  });

  // En móvil se muestra una columna a la vez; arranca en la primera que tenga pedidos.
  const [selected, setSelected] = useState<BoardColumnId>(
    () => columns.find((c) => c.count > 0)?.id ?? "NUEVO",
  );

  // Cocina y caja ven los pedidos nuevos sin recargar a mano.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [router]);

  return (
    <section className="space-y-4" aria-labelledby="orders-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="orders-title" className="text-2xl font-extrabold">Pedidos</h2>
        <button type="button" className="btn-secondary" onClick={() => startRefresh(() => router.refresh())} disabled={refreshing}>
          {refreshing ? <Spinner /> : <RefreshCw aria-hidden="true" className="h-4 w-4" />}
          Actualizar
        </button>
      </div>

      {/* Selector de columna (móvil/tablet) */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0 lg:hidden" role="tablist" aria-label="Estado de los pedidos">
        {columns.map((c) => (
          <button
            key={c.id}
            role="tab"
            type="button"
            aria-selected={selected === c.id}
            onClick={() => setSelected(c.id)}
            className={cn("chip", selected === c.id && "chip-active")}
          >
            {c.label}
            <span className={cn("rounded-full px-2 text-xs font-extrabold tabular-nums", selected === c.id ? "bg-on-primary/20" : "bg-fg/15")}>{c.count}</span>
          </button>
        ))}
      </div>

      {orders.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Todavía no hay pedidos" description="Acá aparecerán las solicitudes del catálogo web y las ventas internas." />
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 2xl:grid-cols-4">
          {columns.map((c) => (
            <div key={c.id} className={cn("min-w-0 space-y-3", selected === c.id ? "block" : "hidden", "lg:block")}>
              <h3 className="hidden items-center justify-between rounded-lg border-2 border-fg/25 px-3 py-2 text-sm font-extrabold uppercase tracking-wide lg:flex">
                {c.label}
                <span className="rounded-full bg-fg/15 px-2 text-xs tabular-nums">{c.count}</span>
              </h3>
              {c.items.length === 0 ? (
                <p className="rounded-xl border-2 border-dashed border-fg/30 px-3 py-6 text-center text-sm text-fg/70">
                  Sin pedidos en este estado.
                </p>
              ) : (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3">
                  {c.items.map((o) => (
                    <OrderCard key={o.id} order={o} canUpdate={o.isWeb ? canUpdateWeb : canUpdate} now={now} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
