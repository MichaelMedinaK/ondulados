import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { DEFAULT_PRICING_RULES } from "@/lib/constants";
import {
  getDashboardStats,
  getIngredients,
  getOrders,
  getPricingRules,
  getProducts,
  getRecipes,
} from "@/lib/queries";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { permissions } = session.user;
  const canReadStock = hasPermission(permissions, "STOCK_READ");
  const canSell = hasPermission(permissions, "ORDER_CREATE");
  const canReadOrders = hasPermission(permissions, "ORDER_READ");

  // Solo se consulta lo que el rol puede ver.
  const [products, orders, stats, ingredients, recipes, pricingRules] = await Promise.all([
    canReadStock || canSell ? getProducts() : [],
    canReadOrders ? getOrders() : [],
    canReadOrders ? getDashboardStats() : null,
    canReadStock ? getIngredients() : [],
    canReadStock ? getRecipes() : [],
    canReadStock ? getPricingRules() : { ...DEFAULT_PRICING_RULES },
  ]);

  return (
    <DashboardShell
      user={{ name: session.user.name ?? session.user.email ?? "Usuario", role: session.user.role }}
      permissions={permissions}
      products={products}
      orders={orders}
      stats={stats}
      ingredients={ingredients}
      recipes={recipes}
      pricingRules={pricingRules}
    />
  );
}
