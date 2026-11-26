"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";

interface ThemeToggleProps {
  iconOnly?: boolean;
  className?: string;
}

// Íconos y textos se alternan por CSS (variante dark:), así no hay desajuste de hidratación.
export function ThemeToggle({ iconOnly = false, className }: ThemeToggleProps) {
  const toggle = () => {
    const isDark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", isDark ? "dark" : "light");
    } catch {
      // Sin almacenamiento disponible: el cambio aplica solo a esta sesión.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Cambiar entre modo claro y oscuro"
      className={cn(iconOnly ? "btn-icon" : "btn", "border-2 border-fg/40 hover:bg-fg/10", className)}
    >
      <Moon aria-hidden="true" className="h-5 w-5 dark:hidden" />
      <Sun aria-hidden="true" className="hidden h-5 w-5 dark:block" />
      <span className={cn(iconOnly && "sr-only", "dark:hidden")}>Modo oscuro</span>
      <span className={cn(iconOnly && "sr-only", "hidden dark:inline")}>Modo claro</span>
    </button>
  );
}
