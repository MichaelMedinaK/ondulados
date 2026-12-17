import { CircleAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { logoutAction } from "@/actions/auth";
import { getCurrentAccess, SCHEDULE_EDITOR_ROLES } from "@/lib/authz";
import { hasPermission } from "@/lib/permissions";
import { todayKey } from "@/lib/schedule";
import {
  getCurrentWeekSchedule,
  getDashboardStats,
  getOrders,
  getProducts,
  getStaff,
  getStockItems,
} from "@/lib/queries";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function ManagementPage() {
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
  if (role === "ADMIN") redirect("/gestion/admin/pedidos");

  const canReadStock = hasPermission(permissions, "STOCK_READ");
  const canSell = hasPermission(permissions, "ORDER_CREATE");
  const canReadOrders = hasPermission(permissions, "ORDER_READ");

  const canEditSchedule = SCHEDULE_EDITOR_ROLES.includes(role);

  // Solo se consulta lo que el rol puede ver.
  const [products, stockItems, orders, stats, schedule, staff] = await Promise.all([
    canReadStock || canSell ? getProducts(hasPermission(permissions, "STOCK_WRITE")) : [],
    canReadStock ? getStockItems() : [],
    canReadOrders ? getOrders() : [],
    canReadOrders ? getDashboardStats() : null,
    getCurrentWeekSchedule(),
    canEditSchedule ? getStaff() : undefined,
  ]);

  return (
    <DashboardShell
      user={{ name, role }}
      permissions={permissions}
      products={products}
      stockItems={stockItems}
      orders={orders}
      stats={stats}
      schedule={schedule}
      staff={staff}
      today={todayKey()}
    />
  );
}
