import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { PublicOrderForm } from "@/components/storefront/PublicOrderForm";
import { prisma } from "@/lib/prisma";
import { todayKey } from "@/lib/schedule";
import { activeMenuProduct } from "@/lib/stock";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const products = await prisma.product.findMany({
    where: activeMenuProduct,
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, name: true, category: true, price: true },
  });

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header className="flex items-center justify-between gap-3">
        <Logo variant="circular" className="w-14 sm:w-16" />
        <div className="flex items-center gap-2">
          <ThemeToggle iconOnly />
          <Link href="/gestion" className="btn-ghost">Gestión</Link>
        </div>
      </header>
      <section aria-labelledby="catalog-title" className="space-y-2">
        <h1 id="catalog-title" className="text-3xl font-extrabold">Hacé tu pedido</h1>
        <p className="text-fg/80">
          Elegí del catálogo y envianos tu pedido. El costo del delivery depende de la zona y lo confirmamos por WhatsApp después de que lo envíes.
        </p>
      </section>
      <PublicOrderForm
        products={products.map((product) => ({ ...product, price: product.price.toNumber() }))}
        businessPhone={process.env.ORDERS_WHATSAPP_NUMBER}
        today={todayKey()}
      />
    </main>
  );
}
