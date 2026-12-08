"use client";

import { BookOpen, Boxes, ChefHat, ClipboardList, LogOut, PanelLeftClose, PanelLeftOpen, ShoppingCart, Users } from "lucide-react";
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
} from "@/types";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { EmptyState } from "@/components/ui/EmptyState";
import { ToastProvider } from "@/components/ui/Toast";
import { CatalogPanel } from "./CatalogPanel";
import { CostingPanel, ingredientIsLow } from "./CostingPanel";
import { KpiBar } from "./KpiBar";
import { NewSalePanel } from "./NewSalePanel";
import { OrdersPanel } from "./OrdersPanel";
import { isLowStock } from "./product-ui";
import { StockPanel } from "./StockPanel";

type TabId = "catalog" | "stock" | "costing" | "sale" | "orders";

const TABS: { id: TabId; label: string; icon: LucideIcon; permission: Permission }[] = [
  { id: "catalog", label: "Catálogo", icon: BookOpen, permission: "STOCK_READ" },
  { id: "stock", label: "Stock", icon: Boxes, permission: "STOCK_READ" },
  { id: "costing", label: "Recetas", icon: ChefHat, permission: "STOCK_READ" },
  { id: "sale", label: "Nueva venta", icon: ShoppingCart, permission: "ORDER_CREATE" },
  { id: "orders", label: "Pedidos", icon: ClipboardList, permission: "ORDER_READ" },
];

const SIDEBAR_KEY = "sidebar-collapsed";

interface Props {
  user: { name: string; role: RoleName };
  permissions: Permission[];
  products: ProductDTO[];
  orders: OrderDTO[];
  stats: DashboardStats | null;
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  pricingRules: PricingRulesDTO;
}

export function DashboardShell({
  user,
  permissions,
  products,
  orders,
  stats,
  ingredients,
  recipes,
  pricingRules,
}: Props) {
  const tabs = TABS.filter((t) => hasPermission(permissions, t.permission));
  const [active, setActive] = useState<TabId | undefined>(tabs[0]?.id);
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
  const lowStockCount = products.filter(isLowStock).length;
  const lowIngredientCount = ingredients.filter(ingredientIsLow).length;
  const activeOrders = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status)).length;

  const badgeFor = (id: TabId) => {
    if (id === "orders" && activeOrders > 0) return { count: activeOrders, tone: "bg-amber text-brown" };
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
            "sticky top-0 hidden h-dvh shrink-0 flex-col border-r-2 border-fg/25 bg-surface p-3 transition-[width] duration-200 md:flex",
            collapsed ? "w-20" : "w-64",
          )}
        >
          <h1 className="mb-4 flex justify-center">
            <Logo variant="circular" className={collapsed ? "w-12" : "w-28"} />
          </h1>

          <nav aria-label="Secciones" className="flex-1 space-y-1.5">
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
                    isActive ? "bg-amber text-brown" : "text-fg/80 hover:bg-fg/10",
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
            {user.role === "ADMIN" && (
              <Link
                href="/admin/usuarios"
                aria-label={collapsed ? "Usuarios" : undefined}
                title={collapsed ? "Usuarios" : undefined}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-fg/80 transition hover:bg-fg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
                  collapsed && "justify-center",
                )}
              >
                <Users aria-hidden="true" className="h-5 w-5 shrink-0" />
                {!collapsed && <span className="flex-1">Usuarios</span>}
              </Link>
            )}
          </nav>

          <div className="space-y-2 border-t-2 border-fg/25 pt-3">
            {!collapsed && (
              <div className="px-1 text-sm">
                <p className="truncate font-bold">{user.name}</p>
                <p className="text-xs font-semibold text-fg/70">{user.role}</p>
              </div>
            )}
            <ThemeToggle iconOnly={collapsed} className="w-full" />
            <form action={logoutAction}>
              <button
                type="submit"
                className={cn("btn-ghost w-full", collapsed && "px-0")}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut aria-hidden="true" className="h-5 w-5" />
                {!collapsed && "Cerrar sesión"}
              </button>
            </form>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expandir barra lateral" : "Contraer barra lateral"}
              className={cn("btn-ghost w-full", collapsed && "px-0")}
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="h-5 w-5" />
              ) : (
                <>
                  <PanelLeftClose aria-hidden="true" className="h-5 w-5" />
                  Contraer
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Cabecera (móvil) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b-2 border-fg/25 bg-bg px-4 py-2 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <h1>
              <Logo variant="circular" className="w-11" />
            </h1>
            <div className="min-w-0 text-xs">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <p className="font-semibold text-fg/70">{user.role}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <ThemeToggle iconOnly />
            {user.role === "ADMIN" && (
              <Link href="/admin/usuarios" className="btn-icon border-2 border-fg/40 hover:bg-fg/10" aria-label="Usuarios">
                <Users aria-hidden="true" className="h-5 w-5" />
              </Link>
            )}
            <form action={logoutAction}>
              <button type="submit" className="btn-icon border-2 border-fg/40 hover:bg-fg/10" aria-label="Cerrar sesión">
                <LogOut aria-hidden="true" className="h-5 w-5" />
              </button>
            </form>
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1400px] space-y-4 p-4 pb-32 md:space-y-6 md:p-8 md:pb-8">
            <KpiBar stats={stats} lowStockCount={canReadStock ? lowStockCount : null} />

            {active === "catalog" && (
              <CatalogPanel products={products} canWrite={hasPermission(permissions, "STOCK_WRITE")} />
            )}
            {active === "stock" && (
              <StockPanel products={products} canWrite={hasPermission(permissions, "STOCK_WRITE")} />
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
            {active === "sale" && <NewSalePanel products={products} orders={orders} />}
            {active === "orders" && (
              <OrdersPanel orders={orders} canUpdate={hasPermission(permissions, "ORDER_UPDATE_STATUS")} />
            )}
            {!active && (
              <EmptyState
                icon={ShoppingCart}
                title="Sin secciones habilitadas"
                description="Tu rol no tiene permisos asignados. Contacta a un administrador."
              />
            )}
          </div>
        </main>

        {/* Navegación inferior al alcance del pulgar (móvil) */}
        {tabs.length > 0 && (
          <nav
            aria-label="Secciones"
            className="fixed inset-x-0 bottom-0 z-30 grid border-t-2 border-fg/25 bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
          >
            {tabs.map((t) => {
              const badge = badgeFor(t.id);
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
                      "relative flex h-8 w-16 items-center justify-center rounded-full transition",
                      isActive ? "bg-amber text-brown" : "text-fg/80",
                    )}
                  >
                    <t.icon aria-hidden="true" className="h-5 w-5" />
                    {badge && (
                      <span
                        className={cn(
                          "absolute -right-1 -top-1 min-w-5 rounded-full px-1 text-center text-[10px] font-extrabold leading-5 tabular-nums ring-2 ring-bg",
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
