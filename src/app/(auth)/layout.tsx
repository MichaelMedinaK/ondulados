import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <ThemeToggle iconOnly className="absolute right-4 top-4 px-3 py-2" />
      <div className="w-full max-w-md">
        <h1 className="mb-6 flex justify-center">
          <Logo variant="horizontal" priority className="w-52 sm:w-60" />
        </h1>
        <div className="card p-6 sm:p-8">{children}</div>
      </div>
    </main>
  );
}
