"use client";

import { ArrowRight, Plus, Search, ShoppingCart, UtensilsCrossed } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createOrder } from "@/actions/orders";
import { cn } from "@/lib/cn";
import { DEFAULT_DELIVERY_FEE, type PaymentMethod } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { orderSchema, type OrderInput } from "@/lib/validations";
import type { OrderDTO, ProductDTO } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { useToast } from "@/components/ui/Toast";
import { productIcon, saleLimitOf } from "./product-ui";
import { SaleTicket, type DeliveryMode, type SaleFormState, type TicketLine } from "./SaleTicket";

const EMPTY_FORM: SaleFormState = {
  customerName: "",
  customerPhone: "",
  street: "",
  streetNumber: "",
  apartment: "",
  city: "",
  notes: "",
};

interface Props {
  products: ProductDTO[];
  orders: OrderDTO[];
  onGoToStock?: () => void;
}

export function NewSalePanel({ products, orders, onGoToStock }: Props) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [payment, setPayment] = useState<PaymentMethod>("EFECTIVO");
  const [deliveryFee, setDeliveryFee] = useState(String(DEFAULT_DELIVERY_FEE));
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("delivery");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const menu = useMemo(() => products.filter((p) => p.isActive && !p.usesLegacyCosting && p.stockItemId), [products]);
  const categories = useMemo(
    () => [...new Set(menu.map((p) => p.category).filter((c): c is string => !!c))].sort(),
    [menu],
  );

  // Clientes anteriores: autocompletan teléfono y dirección con su último pedido.
  const customers = useMemo(() => {
    const byName = new Map<string, OrderDTO>();
    for (const o of orders) {
      if (o.isWeb) continue;
      const key = o.customerName.trim().toLowerCase();
      if (!byName.has(key)) byName.set(key, o);
    }
    return byName;
  }, [orders]);

  const q = query.trim().toLowerCase();
  const visible = menu.filter(
    (p) => (!category || p.category === category) && (!q || [p.name, p.category].some((v) => v?.toLowerCase().includes(q))),
  );

  const lines: TicketLine[] = menu
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({ product: p, quantity: cart[p.id], total: p.price * cart[p.id] }));
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
  const fee = deliveryMode === "pickup" ? 0 : Math.max(0, Number(deliveryFee) || 0);
  const total = subtotal + fee;

  const payload: OrderInput = {
    customerName: form.customerName,
    customerPhone: form.customerPhone,
    paymentMethod: payment,
    deliveryFee: fee,
    address: deliveryMode === "pickup" ? null : {
      street: form.street,
      streetNumber: form.streetNumber,
      apartment: form.apartment,
      city: form.city,
      notes: form.notes,
    },
    items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
  };

  const errors: Record<string, string> = {};
  if (attempted) {
    const parsed = orderSchema.safeParse(payload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors[issue.path.join(".")] ??= issue.message;
    }
  }

  const setQty = (product: ProductDTO, quantity: number) =>
    setCart((c) => ({ ...c, [product.id]: Math.min(Math.max(quantity, 0), saleLimitOf(product)) }));

  const setField = (key: keyof SaleFormState, value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      const known = key === "customerName" ? customers.get(value.trim().toLowerCase()) : undefined;
      const untouched = !f.customerPhone && !f.street && !f.streetNumber && !f.apartment && !f.city;
      if (!known || !untouched) return next;
      return {
        ...next,
        customerPhone: known.customerPhone ?? "",
        street: known.address?.street ?? "",
        streetNumber: known.address?.streetNumber ?? "",
        apartment: known.address?.apartment ?? "",
        city: known.address?.city ?? "",
      };
    });

  const reset = () => {
    setCart({});
    setForm(EMPTY_FORM);
    setDeliveryFee(String(DEFAULT_DELIVERY_FEE));
    setDeliveryMode("delivery");
    setPayment("EFECTIVO");
    setAttempted(false);
    setServerError(undefined);
  };

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheetOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setServerError(undefined);
    if (!orderSchema.safeParse(payload).success) return;

    startTransition(async () => {
      const res = await createOrder(payload);
      if (!res.ok) {
        setServerError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(`Pedido #${res.data?.number} registrado.`);
      reset();
      setSheetOpen(false);
    });
  };

  return (
    <section className="space-y-4" aria-labelledby="sale-title">
      <h2 id="sale-title" className="text-2xl font-extrabold">Nueva venta</h2>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start xl:gap-6">
        <div className="space-y-4">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-fg/60" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto"
              className="input pl-10"
              aria-label="Buscar producto"
            />
          </div>

          {categories.length > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label="Categorías">
              {[null, ...categories].map((c) => (
                <button
                  key={c ?? "all"}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={cn("chip", category === c && "chip-active")}
                >
                  {c ?? "Todos"}
                </button>
              ))}
            </div>
          )}

          {visible.length === 0 ? (
            <EmptyState
              icon={UtensilsCrossed}
              title="No hay productos para mostrar"
              description={menu.length === 0 ? "Carga productos en la sección Stock." : "Prueba con otra búsqueda o categoría."}
              action={menu.length === 0 && onGoToStock ? (
                <button type="button" className="btn-primary" onClick={onGoToStock}>
                  Ir a Stock
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              ) : undefined}
            />
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]">
              {visible.map((p) => (
                <ProductCard key={p.id} product={p} quantity={cart[p.id] ?? 0} onChange={(n) => setQty(p, n)} />
              ))}
            </ul>
          )}
        </div>

        <SaleTicket
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          lines={lines}
          form={form}
          onField={setField}
          customerNames={[...customers.values()].map((o) => o.customerName)}
          payment={payment}
          onPayment={setPayment}
          deliveryFee={deliveryFee}
          onDeliveryFee={setDeliveryFee}
          deliveryMode={deliveryMode}
          onDeliveryMode={setDeliveryMode}
          subtotal={subtotal}
          fee={fee}
          total={total}
          errors={errors}
          serverError={serverError}
          pending={pending}
          onQuantity={setQty}
          onClear={() => setCart({})}
          onSubmit={submit}
        />
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-[35] bg-bg/80 xl:hidden" onClick={() => setSheetOpen(false)} aria-hidden="true" />
      )}

      {/* Deja libre el fondo para que la barra flotante no tape la última fila */}
      {itemCount > 0 && <div aria-hidden="true" className="hidden h-14 md:block xl:hidden" />}

      {/* Barra de acceso rápido al ticket (móvil) */}
      {itemCount > 0 && !sheetOpen && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 px-3 pb-3 md:inset-x-auto md:bottom-4 md:right-4 md:w-96 md:px-0 md:pb-0 xl:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-controls="ticket"
            className="btn-primary h-14 w-full justify-between px-4 text-base shadow-card"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart aria-hidden="true" className="h-5 w-5" />
              Ver pedido ({itemCount})
            </span>
            <span className="text-lg font-extrabold tabular-nums">{formatCurrency(total)}</span>
          </button>
        </div>
      )}
    </section>
  );
}

function ProductCard({
  product,
  quantity,
  onChange,
}: {
  product: ProductDTO;
  quantity: number;
  onChange: (quantity: number) => void;
}) {
  const Icon = productIcon(product.category);
  const soldOut = product.available <= 0;
  const low = !soldOut && product.lowStock;
  const canAdd = !soldOut && quantity < saleLimitOf(product);

  return (
    <li
      className={cn(
        "card flex min-w-0 flex-wrap items-center gap-3 p-3 transition min-[380px]:flex-nowrap sm:flex-col sm:items-stretch",
        quantity > 0 && "border-fg/40",
        soldOut && "opacity-60",
      )}
    >
      {/* Toda la zona de información suma una unidad con un toque */}
      <div
        role="presentation"
        onClick={() => canAdd && onChange(quantity + 1)}
        className={cn("flex min-w-0 flex-1 items-center gap-3 sm:flex-col sm:items-start", canAdd && "cursor-pointer")}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-fg/10 sm:h-14 sm:w-14">
          <Icon aria-hidden="true" className="h-6 w-6 sm:h-7 sm:w-7" />
        </span>
        <div className="min-w-0">
          <p className="font-bold leading-tight sm:line-clamp-2">{product.name}</p>
          <p className="text-lg font-extrabold tabular-nums">{formatCurrency(product.price)}</p>
          <p className={cn("text-xs font-semibold", soldOut || low ? "text-danger" : "text-fg/70")}>
            {soldOut
                ? "Agotado"
                : low
                  ? `Quedan ${product.available}`
                  : `${product.available} disp.`}
          </p>
        </div>
      </div>

      {quantity === 0 ? (
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => onChange(1)}
          className="btn-secondary shrink-0 px-3 sm:w-full"
          aria-label={`Agregar ${product.name}`}
        >
          <Plus aria-hidden="true" className="h-5 w-5" />
          <span className="sr-only sm:not-sr-only">Agregar</span>
        </button>
      ) : (
        <QuantityStepper
          value={quantity}
          label={product.name}
          onDecrement={() => onChange(quantity - 1)}
          onIncrement={() => onChange(quantity + 1)}
          disableIncrement={!canAdd}
          className="w-full shrink-0 justify-between min-[380px]:w-auto sm:w-full"
        />
      )}
    </li>
  );
}
