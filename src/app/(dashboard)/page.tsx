import { CircleAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { logoutAction } from "@/actions/auth";
import { getCurrentAccess, SCHEDULE_EDITOR_ROLES } from "@/lib/authz";
import { hasPermission } from "@/lib/permissions";
import { todayKey } from "@/lib/schedule";
import { DEFAULT_PRICING_RULES } from "@/lib/constants";
import {
  getCurrentWeekSchedule,
  getDashboardStats,
  getIngredients,
  getOrders,
  getPricingRules,
  getProducts,
  getRecipes,
  getStaff,
} from "@/lib/queries";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function HomePage() {
  const access = await getCurrentAccess();
  if (!access.ok) {
    if (access.reason === "anonymous") redirect("/login");
    const passwordChanged = access.reason === "password_changed";

    return (
      <main className="mx-auto max-w-lg p-4 md:p-8">
        <EmptyState
          icon={CircleAlert}
          title={passwordChanged ? "Sesión finalizada" : "Cuenta sin acceso"}
          description={access.error}
          action={
            <form action={logoutAction}>
              <button type="submit" className="btn-secondary">
                {passwordChanged ? "Volver a iniciar sesión" : "Cerrar sesión"}
              </button>
            </form>
          }
        />
      </main>
    );
  }

  const { name, role, permissions } = access.user;
  if (role === "ADMIN") redirect("/admin/usuarios");

  const canReadStock = hasPermission(permissions, "STOCK_READ");
  const canSell = hasPermission(permissions, "ORDER_CREATE");
  const canReadOrders = hasPermission(permissions, "ORDER_READ");

  const canEditSchedule = SCHEDULE_EDITOR_ROLES.includes(role);

  // Solo se consulta lo que el rol puede ver.
  const [products, orders, stats, ingredients, recipes, pricingRules, schedule, staff] = await Promise.all([
    canReadStock || canSell ? getProducts() : [],
    canReadOrders ? getOrders() : [],
    canReadOrders ? getDashboardStats() : null,
    canReadStock ? getIngredients() : [],
    canReadStock ? getRecipes() : [],
    canReadStock ? getPricingRules() : { ...DEFAULT_PRICING_RULES },
    getCurrentWeekSchedule(),
    canEditSchedule ? getStaff() : undefined,
  ]);

  return (
    <DashboardShell
      user={{ name, role }}
      permissions={permissions}
      products={products}
      orders={orders}
      stats={stats}
      ingredients={ingredients}
      recipes={recipes}
      pricingRules={pricingRules}
      schedule={schedule}
      staff={staff}
      today={todayKey()}
    />
  );
}
