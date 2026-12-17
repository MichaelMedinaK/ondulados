import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { OrdersPanel } from "@/components/dashboard/OrdersPanel";
import { authorizeAdmin } from "@/lib/authz";
import { getOrders } from "@/lib/queries";

export default async function AdminOrdersPage() {
  const access = await authorizeAdmin();
  if (!access.ok) redirect("/gestion");

  return (
    <AdminShell name={access.user.name} section="orders" wide>
      <OrdersPanel orders={await getOrders()} canUpdate canUpdateWeb />
    </AdminShell>
  );
}
