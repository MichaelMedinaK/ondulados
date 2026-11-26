import { Banknote, ClipboardList, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { DashboardStats } from "@/types";

type Tone = "success" | "warning" | "danger" | "neutral";

const TONE: Record<Tone, string> = {
  success: "bg-primary text-on-primary",
  warning: "bg-amber text-brown",
  danger: "bg-fg text-on-primary",
  neutral: "bg-fg/10 text-fg",
};

interface KpiCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  tone: Tone;
  className?: string;
}

function KpiCard({ icon: Icon, label, value, hint, tone, className }: KpiCardProps) {
  return (
    <div className={cn("card flex flex-col gap-1 p-3 lg:flex-row lg:items-center lg:gap-4 lg:p-4", className)}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl lg:h-12 lg:w-12", TONE[tone])}>
        <Icon aria-hidden="true" className="h-5 w-5 lg:h-6 lg:w-6" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-fg/70 lg:text-sm">{label}</p>
        <p className="truncate text-xl font-extrabold tabular-nums leading-tight xl:text-2xl">{value}</p>
        {hint && <p className="truncate text-xs text-fg/70">{hint}</p>}
      </div>
    </div>
  );
}

interface KpiBarProps {
  stats: DashboardStats | null;
  lowStockCount: number | null;
}

export function KpiBar({ stats, lowStockCount }: KpiBarProps) {
  if (!stats && lowStockCount === null) return null;

  return (
    <section aria-label="Indicadores del día" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
      {stats && (
        <>
          <KpiCard
            icon={Banknote}
            label="Ventas del día"
            value={formatCurrency(stats.salesToday)}
            hint={`${stats.ordersToday} ${stats.ordersToday === 1 ? "pedido" : "pedidos"}`}
            tone="success"
            className="col-span-2 max-sm:flex-row max-sm:items-center max-sm:gap-3 sm:col-span-1"
          />
          <KpiCard
            icon={ClipboardList}
            label="Pedidos activos"
            value={String(stats.activeOrders)}
            hint="Sin entregar"
            tone="warning"
          />
        </>
      )}
      {lowStockCount !== null && (
        <KpiCard
          icon={TriangleAlert}
          label="Stock crítico"
          value={String(lowStockCount)}
          hint="Bajo el mínimo"
          tone={lowStockCount > 0 ? "danger" : "neutral"}
        />
      )}
    </section>
  );
}
