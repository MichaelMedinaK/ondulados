import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-fg/80">El enlace no es válido.</p>
        <Link href="/forgot-password" className="btn-primary w-full">
          Solicitar un nuevo enlace
        </Link>
      </div>
    );
  }

  return <ResetPasswordForm token={token} />;
}
