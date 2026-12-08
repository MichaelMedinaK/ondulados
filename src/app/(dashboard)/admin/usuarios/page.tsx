import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { authorizeAdmin } from "@/lib/authz";
import { getUsers } from "@/lib/queries";
import { UsersPanel } from "@/components/admin/UsersPanel";

export default async function UsersPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const authz = await authorizeAdmin();
  if (!authz.ok) redirect("/");

  return <UsersPanel users={await getUsers()} currentUserId={session.user.id} />;
}
