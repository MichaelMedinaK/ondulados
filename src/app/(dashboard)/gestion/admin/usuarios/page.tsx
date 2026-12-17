import { redirect } from "next/navigation";
import { authorizeAdmin } from "@/lib/authz";
import { getUsers } from "@/lib/queries";
import { AdminShell } from "@/components/admin/AdminShell";
import { UsersPanel } from "@/components/admin/UsersPanel";

export default async function UsersPage() {
  const authz = await authorizeAdmin();
  if (!authz.ok) redirect("/gestion");

  return (
    <AdminShell name={authz.user.name} section="users">
      <UsersPanel users={await getUsers()} currentUserId={authz.user.id} />
    </AdminShell>
  );
}
