import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";
import { getCurrentAccess } from "@/lib/authz";

export default async function ChangePasswordPage() {
  const access = await getCurrentAccess();
  if (!access.ok) redirect(access.reason === "anonymous" ? "/login" : "/gestion");

  return (
    <main className="mx-auto w-full max-w-lg space-y-4 p-4 md:p-8">
      <Link href="/gestion" className="btn-secondary">
        <ArrowLeft aria-hidden="true" className="h-5 w-5" />
        Volver al panel
      </Link>
      <section className="card space-y-4" aria-labelledby="password-title">
        <h1 id="password-title" className="text-xl font-extrabold">Mi contraseña</h1>
        <p className="text-sm text-fg/70">Al cambiarla, deberás volver a iniciar sesión.</p>
        <UpdatePasswordForm />
      </section>
    </main>
  );
}
