"use client";

import { BookOpen, Boxes, CalendarDays, ClipboardList, KeyRound, LogOut, PanelLeftClose, PanelLeftOpen, Plus, ShoppingCart } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { logoutAction } from "@/actions/auth";
import { cn } from "@/lib/cn";
import { ACTIVE_ORDER_STATUSES } from "@/lib/constants";
import { hasPermission, type Permission, type RoleName } from "@/lib/permissions";
import type {
  DashboardStats,
  IngredientDTO,
  OrderDTO,
  PricingRulesDTO,
  ProductDTO,
  RecipeDTO,
  StaffDTO,
  StockItemDTO,
  WeekScheduleDTO,
} from "@/types";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { EmptyState } from "@/components/ui/EmptyState";
import { ToastProvider } from "@/components/ui/Toast";
import { CatalogPanel } from "./CatalogPanel";
import { CostingPanel, ingredientIsLow } from "./CostingPanel";
import { KpiBar } from "./KpiBar";
import { NewSalePanel } from "./NewSalePanel";
import { OrderStatusBadge } from "./order-ui";
import { OrdersPanel } from "./OrdersPanel";
import { isLowStock } from "./product-ui";
import { SchedulePanel } from "./SchedulePanel";
import { StockPanel } from "./StockPanel";

type TabId = "catalog" | "stock" | "costing" | "sale" | "orders" | "schedule";

// Sin permiso, la sección la ve cualquier cuenta con acceso al panel.
const TABS: { id: TabId; label: string; icon: LucideIcon; permission?: Permission }[] = [
  { id: "catalog", label: "Catálogo", icon: BookOpen, permission: "STOCK_READ" },
  { id: "stock", label: "Stock", icon: Boxes, permission: "STOCK_READ" },
  // Recetas y costeo detallado quedan ocultos por ahora; el código sigue disponible.
  { id: "sale", label: "Nueva venta", icon: ShoppingCart, permission: "ORDER_CREATE" },
  { id: "orders", label: "Pedidos", icon: ClipboardList, permission: "ORDER_READ" },
  { id: "schedule", label: "Horarios", icon: CalendarDays },
];

const SIDEBAR_KEY = "sidebar-collapsed";

interface Props {
  user: { name: string; role: RoleName };
  permissions: Permission[];
  products: ProductDTO[];
  stockItems: StockItemDTO[];
  orders: OrderDTO[];
  stats: DashboardStats | null;
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  pricingRules: PricingRulesDTO;
  schedule: WeekScheduleDTO;
  today: string;
  // Solo para quienes pueden cargar horarios.
  staff?: StaffDTO[];
}

export function DashboardShell({
  user,
  permissions,
  products,
  stockItems,
  orders,
  stats,
  ingredients,
  recipes,
  pricingRules,
  schedule,
  today,
  staff,
}: Props) {
  const tabs = TABS.filter((t) => !t.permission || hasPermission(permissions, t.permission));
  // "home" es el resumen general, al que se vuelve tocando el logo.
  const [active, setActive] = useState<TabId | "home">("home");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
  }, []);

  const toggleSidebar = () => {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      return !c;
    });
  };

  const canReadStock = hasPermission(permissions, "STOCK_READ");
  const canReadOrders = hasPermission(permissions, "ORDER_READ");
  const canCreateOrder = hasPermission(permissions, "ORDER_CREATE");
  const lowStockCount = stockItems.filter(isLowStock).length;
  const lowIngredientCount = ingredients.filter(ingredientIsLow).length;
  const activeOrders = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
  const recentActiveOrders = activeOrders.slice(0, 3);

  const badgeFor = (id: TabId) => {
    if (id === "orders" && activeOrders.length > 0) return { count: activeOrders.length, tone: "bg-amber text-brown" };
    if (id === "stock" && lowStockCount > 0) return { count: lowStockCount, tone: "bg-danger text-on-primary" };
    if (id === "costing" && lowIngredientCount > 0) {
      return { count: lowIngredientCount, tone: "bg-danger text-on-primary" };
    }
    return null;
  };

  return (
    <ToastProvider>
      <div className="min-h-dvh md:flex">
        {/* Barra lateral persistente y colapsable (escritorio) */}
        <aside
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/10 bg-surface p-3 transition-[width] duration-200 md:flex",
            collapsed ? "w-20" : "w-64",
          )}
        >
          <div className={cn("mb-5 flex items-center gap-2", collapsed ? "flex-col" : "justify-between")}>
            <h1>
              <HomeButton isActive={active === "home"} onClick={() => setActive("home")}>
                <Logo variant="circular" className={collapsed ? "w-11" : "w-16"} />
              </HomeButton>
            </h1>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-controls="desktop-sections"
              aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
              title={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
              className="btn-icon text-muted hover:bg-fg/5 hover:text-fg"
            >
              {collapsed ? <PanelLeftOpen aria-hidden="true" className="h-4 w-4" /> : <PanelLeftClose aria-hidden="true" className="h-4 w-4" />}
            </button>
          </div>

          <nav id="desktop-sections" aria-label="Secciones" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {tabs.map((t) => {
              const badge = badgeFor(t.id);
              const isActive = active === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActive(t.id)}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={collapsed ? t.label : undefined}
                  title={collapsed ? t.label : undefined}
                  className={cn(
                    "relative flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
                    collapsed && "justify-center",
                    isActive ? "bg-amber/10 text-amber" : "text-muted hover:bg-fg/5 hover:text-fg",
                  )}
                >
                  <t.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                  {!collapsed && <span className="flex-1">{t.label}</span>}
                  {badge && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums",
                        badge.tone,
                        collapsed && "absolute right-1 top-1 px-1.5 text-[10px]",
                      )}
                    >
                      {badge.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 space-y-1 border-t border-border/10 pt-3">
            {!collapsed && (
              <div className="px-1 text-sm">
                <p className="truncate font-bold">{user.name}</p>
                <p className="text-xs font-medium text-muted">{user.role}</p>
              </div>
            )}
            <ThemeToggle iconOnly={collapsed} className={cn("w-full", !collapsed && "justify-start px-3")} />
            <Link
              href="/gestion/cuenta/contrasena"
              className={cn("btn-ghost w-full text-muted", collapsed ? "px-0" : "justify-start px-3")}
              aria-label="Mi contraseña"
              title="Mi contraseña"
            >
              <KeyRound aria-hidden="true" className="h-5 w-5" />
              {!collapsed && "Mi contraseña"}
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className={cn("btn-ghost w-full text-muted", collapsed ? "px-0" : "justify-start px-3")}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut aria-hidden="true" className="h-5 w-5" />
                {!collapsed && "Cerrar sesión"}
              </button>
            </form>
          </div>
        </aside>

        {/* Cabecera (móvil) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border/10 bg-surface px-4 py-2 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <h1>
              <HomeButton isActive={active === "home"} onClick={() => setActive("home")}>
                <Logo variant="circular" className="w-11" />
              </HomeButton>
            </h1>
            <div className="min-w-0 text-xs">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <p className="font-semibold text-fg/70">{user.role}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-0.5">
            <ThemeToggle iconOnly />
            <Link
              href="/gestion/cuenta/contrasena"
              className="btn-icon text-muted hover:bg-fg/10"
              aria-label="Mi contraseña"
              title="Mi contraseña"
            >
              <KeyRound aria-hidden="true" className="h-5 w-5" />
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="btn-icon text-muted hover:bg-fg/10" aria-label="Cerrar sesión">
                <LogOut aria-hidden="true" className="h-5 w-5" />
              </button>
            </form>
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1600px] space-y-4 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-6 md:pb-6">
            {active === "home" &&
              (tabs.length > 0 ? (
                <section aria-labelledby="home-title" className="space-y-4">
                  <h2 id="home-title" className="text-xl font-extrabold">Hola, {user.name.split(" ")[0]}</h2>
                  <KpiBar
                    stats={stats}
                    lowStockCount={canReadStock ? lowStockCount : null}
                    onViewOrders={canReadOrders ? () => setActive("orders") : undefined}
                    onViewStock={canReadStock ? () => setActive("stock") : undefined}
                  />
                  {canCreateOrder && (
                    <button type="button" className="btn-primary w-full md:hidden" onClick={() => setActive("sale")}>
                      <Plus aria-hidden="true" className="h-5 w-5" />
                      Nueva venta
                    </button>
                  )}
                  {canReadOrders && (
                    <section aria-labelledby="home-activity-title" className="card md:hidden">
                      <h3 id="home-activity-title" className="font-extrabold">Pedidos en curso</h3>
                      {recentActiveOrders.length > 0 ? (
                        <ul className="mt-2 divide-y divide-border/10">
                          {recentActiveOrders.map((order) => (
                            <li key={order.id} className="flex items-center justify-between gap-2 py-2 last:pb-0">
                              <div className="min-w-0">
                                <p className="text-sm font-bold tabular-nums">Pedido #{order.number}</p>
                                {order.customerName && <p className="truncate text-xs text-muted">{order.customerName}</p>}
                              </div>
                              <OrderStatusBadge status={order.status} className="shrink-0" />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-muted">No hay pedidos en curso para mostrar.</p>
                      )}
                    </section>
                  )}
                  <nav aria-label="Accesos directos" className="hidden grid-cols-3 gap-3 md:grid lg:grid-cols-6">
                    {tabs.map((t) => {
                      const badge = badgeFor(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActive(t.id)}
                          className="card relative flex min-h-24 flex-col items-center justify-center gap-2 p-3 text-sm font-bold transition hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]"
                        >
                          <t.icon aria-hidden="true" className="h-6 w-6 text-amber" />
                          {t.label}
                          {badge && (
                            <span className={cn("absolute right-2 top-2 rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums", badge.tone)}>
                              {badge.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </section>
              ) : (
                <EmptyState
                  icon={ShoppingCart}
                  title="Sin secciones habilitadas"
                  description="Tu rol no tiene permisos asignados. Contacta a un administrador."
                />
              ))}

            {active === "catalog" && (
              <CatalogPanel
                products={products}
                stockItems={stockItems}
                canWrite={hasPermission(permissions, "STOCK_WRITE")}
              />
            )}
            {active === "stock" && (
              <StockPanel items={stockItems} canWrite={hasPermission(permissions, "STOCK_WRITE")} />
            )}
            {active === "costing" && (
              <CostingPanel
                ingredients={ingredients}
                recipes={recipes}
                products={products}
                rules={pricingRules}
                canWrite={hasPermission(permissions, "STOCK_WRITE")}
              />
            )}
            {active === "sale" && <NewSalePanel products={products} orders={orders} onGoToStock={canReadStock ? () => setActive("stock") : undefined} />}
            {active === "orders" && (
              <OrdersPanel orders={orders} canUpdate={hasPermission(permissions, "ORDER_UPDATE_STATUS")} />
            )}
            {active === "schedule" && <SchedulePanel initial={schedule} today={today} staff={staff} />}
          </div>
        </main>

        {/* Navegación inferior al alcance del pulgar (móvil) */}
        {tabs.length > 0 && (
          <nav
            aria-label="Secciones"
            className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border/10 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
          >
            {tabs.map((t) => {
              const badge = active === "home" ? null : badgeFor(t.id);
              const isActive = active === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActive(t.id)}
                  aria-current={isActive ? "page" : undefined}
                  className="flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                  <span
                    className={cn(
                      "relative flex h-8 w-full max-w-16 items-center justify-center rounded-full transition",
                      isActive ? "bg-amber/10 text-amber" : "text-muted",
                    )}
                  >
                    <t.icon aria-hidden="true" className="h-5 w-5" />
                    {badge && (
                      <span
                        className={cn(
                          "absolute -top-1 right-0 min-w-5 rounded-full px-1 text-center text-[10px] font-extrabold leading-5 tabular-nums ring-2 ring-bg",
                          badge.tone,
                        )}
                      >
                        {badge.count}
                      </span>
                    )}
                  </span>
                  <span className={isActive ? "text-fg" : "text-fg/80"}>{t.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </ToastProvider>
  );
}

function HomeButton({ isActive, onClick, children }: { isActive: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      aria-label="Inicio"
      title="Inicio"
      className="block rounded-2xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
    >
      {children}
    </button>
  );
}