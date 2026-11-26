import { Skeleton } from "@/components/ui/Skeleton";

// Esqueleto del dashboard mientras el servidor valida la sesión y consulta la base de datos.
export default function DashboardLoading() {
  return (
    <div className="min-h-dvh md:flex" role="status" aria-label="Cargando el tablero">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-3 border-r-2 border-fg/25 bg-surface p-3 md:flex">
        <Skeleton className="mx-auto h-28 w-28 rounded-full" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </aside>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b-2 border-fg/25 px-4 py-3 md:hidden">
          <Skeleton className="h-11 w-11 rounded-full" />
          <Skeleton className="h-11 w-24" />
        </div>

        <div className="mx-auto w-full max-w-[1400px] space-y-6 p-4 md:p-8">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <Skeleton className="h-24 sm:h-20" />
            <Skeleton className="h-24 sm:h-20" />
            <Skeleton className="h-24 sm:h-20" />
          </div>
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-11" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">Cargando...</span>
    </div>
  );
}
