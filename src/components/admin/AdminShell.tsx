import { CalendarDays, ClipboardList, KeyRound, LogOut, Settings2, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { ToastProvider } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

const SECTIONS = [
  { id: "orders", href: "/gestion/admin/pedidos", label: "Pedidos", icon: ClipboardList },
  { id: "users", href: "/gestion/admin/usuarios", label: "Usuarios", icon: Users },
  { id: "schedule", href: "/gestion/admin/horarios", label: "Horarios", icon: CalendarDays },
  { id: "pricing", href: "/gestion/admin/parametros", label: "Parámetros", icon: Settings2 },
] as const;

interface Props {
  name: string;
  section: (typeof SECTIONS)[number]["id"];
  // Ancho extendido para vistas con tablas o calendarios.
  wide?: boolean;
  children: ReactNode;
}

export function AdminShell({ name, section, wide, children }: Props) {
  return (
    <ToastProvider>
      <div className={cn("mx-auto w-full space-y-6 p-4 md:p-8", wide ? "max-w-7xl" : "max-w-4xl")}>
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Logo variant="circular" className="w-11 shrink-0 sm:w-12" />
            <div className="min-w-0">
              <h1 className="font-extrabold sm:text-xl">Administración</h1>
              <p className="truncate text-sm text-fg/70">{name}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle iconOnly />
            <Link
              href="/gestion/cuenta/contrasena"
              className="btn-icon"
              aria-label="Mi contraseña"
              title="Mi contraseña"
            >
              <KeyRound aria-hidden="true" className="h-5 w-5" />
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="btn-ghost" aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut aria-hidden="true" className="h-5 w-5" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            </form>
          </div>
        </header>
        <nav aria-label="Secciones de administración" className="flex flex-wrap gap-2">
          {SECTIONS.map(({ id, href, label, icon: Icon }) => (
            <Link
              key={id}
              href={href}
              aria-current={section === id ? "page" : undefined}
              className={cn("chip", section === id && "chip-active")}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>
        <main>{children}</main>
      </div>
    </ToastProvider>
  );
}
