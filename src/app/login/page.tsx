import Image from "next/image";
import { LoginForm } from "@/components/auth/LoginForm";
import { FormMessage } from "@/components/auth/form-feedback";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ contrasena?: string }>;
}) {
  const { contrasena } = await searchParams;

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center bg-brown px-4 py-20">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <Image src="/login-bg.webp" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-brown/40 dark:bg-bg/55" />
      </div>
      <div className="absolute right-4 top-4 rounded-lg bg-surface shadow-card">
        <ThemeToggle iconOnly />
      </div>
      <div className="card w-full max-w-md space-y-4 rounded-2xl p-6 sm:p-8 motion-safe:animate-login-in">
        <h1 className="flex justify-center">
          <Logo variant="horizontal" priority className="w-36 sm:w-40" />
        </h1>
        {contrasena === "actualizada" && (
          <FormMessage state={{ ok: true, message: "Contraseña actualizada. Inicia sesión con tu nueva contraseña." }} />
        )}
        <LoginForm />
      </div>
    </main>
  );
}
