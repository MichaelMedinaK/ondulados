import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PricingRulesForm } from "@/components/dashboard/PricingRulesForm";
import { authorizeAdmin } from "@/lib/authz";
import { getPricingRules } from "@/lib/queries";

export default async function PricingSettingsPage() {
  const authz = await authorizeAdmin();
  if (!authz.ok) redirect("/gestion");

  return (
    <AdminShell name={authz.user.name} section="pricing">
      <section className="space-y-4" aria-labelledby="settings-title">
        <h2 id="settings-title" className="text-2xl font-extrabold">Parámetros</h2>
        <PricingRulesForm rules={await getPricingRules()} canWrite />
      </section>
    </AdminShell>
  );
}
