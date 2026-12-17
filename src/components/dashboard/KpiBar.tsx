import { Banknote, ChevronRight, ClipboardList, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { DashboardStats } from "@/types";

type Tone = "success" | "warning" | "danger" | "neutral";

const TONE: Record<Tone, string> = {
  success: "bg-fg/5 text-muted",
  warning: "bg-amber/10 text-amber",
  danger: "bg-danger/10 text-danger",
  neutral: "bg-fg/5 text-muted",
};

interface KpiCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  tone: Tone;
  className?: string;
  onClick?: () => void;
}

function KpiCard({ icon: Icon, label, value, hint, tone, className, onClick }: KpiCardProps) {
  const classes = cn("flex min-w-0 items-center gap-2 rounded-xl border border-border/10 bg-surface p-3 sm:gap-3", className);
  const content = (
    <>
      <span className={cn("hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg min-[380px]:flex", TONE[tone])}>
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-muted">{label}</span>
        <span className="block break-words text-xl font-extrabold tabular-nums leading-tight xl:text-2xl">{value}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </>
  );

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(classes, "text-left transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]")}
    >
      {content}
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-amber" />
    </button>
  ) : (
    <div className={classes}>{content}</div>
  );
}

interface KpiBarProps {
  stats: DashboardStats | null;
  lowStockCount: number | null;
  onViewOrders?: () => void;
  onViewStock?: () => void;
}

export function KpiBar({ stats, lowStockCount, onViewOrders, onViewStock }: KpiBarProps) {
  if (!stats && lowStockCount === null) return null;

  return (
    <section aria-label="Indicadores del día" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
      {stats && (
        <>
          <KpiCard
            icon={Banknote}
            label="Ventas del día"
            value={formatCurrency(stats.salesToday)}
            hint={`${stats.ordersToday} ${stats.ordersToday === 1 ? "pedido" : "pedidos"}`}
            tone="success"
            className="col-span-2 sm:col-span-1"
          />
          <KpiCard
            icon={ClipboardList}
            label="Pedidos activos"
            value={String(stats.activeOrders)}
            hint="Sin entregar"
            tone="warning"
            onClick={onViewOrders}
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
          onClick={onViewStock}
        />
      )}
    </section>
  );
}
