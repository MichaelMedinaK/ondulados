"use client";

import { MessageCircle, ShoppingBag } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { createWebOrder } from "@/actions/orders";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextField } from "@/components/ui/Field";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { Spinner } from "@/components/ui/Spinner";
import { formatCurrency } from "@/lib/format";
import { MAX_WEB_ORDER_LINES } from "@/lib/validations";
import { whatsappLink } from "@/lib/whatsapp";

interface Product {
  id: string;
  name: string;
  category: string | null;
  price: number;
}

function DeliveryNotice() {
  return (
    <p className="rounded-lg border-2 border-amber bg-amber px-3 py-2 text-sm text-brown">
      <strong>El subtotal no incluye delivery.</strong> El costo depende de tu zona y te lo confirmamos por WhatsApp.
    </p>
  );
}

export function PublicOrderForm({ products, businessPhone, today }: { products: Product[]; businessPhone?: string; today: string }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [delivery, setDelivery] = useState(true);
  const [error, setError] = useState<string>();
  const [receipt, setReceipt] = useState<{ number: number; subtotal: number; delivery: boolean }>();
  const [pending, startTransition] = useTransition();

  const selected = products.flatMap((product) => {
    const quantity = cart[product.id];
    return quantity > 0 ? [{ ...product, quantity, cents: Math.round(product.price * 100) * quantity }] : [];
  });
  const subtotal = selected.reduce((sum, item) => sum + item.cents, 0) / 100;

  function changeQuantity(id: string, delta: number) {
    setCart((current) => ({ ...current, [id]: Math.min(999, Math.max(0, (current[id] ?? 0) + delta)) }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "");
    setError(undefined);

    startTransition(async () => {
      const result = await createWebOrder({
        customerName: text("customerName"),
        customerPhone: text("customerPhone"),
        delivery: delivery ? {
          zone: text("deliveryZone"),
          address: { street: text("street"), streetNumber: text("streetNumber"), apartment: text("apartment") },
          date: text("deliveryDate"),
          time: text("deliveryTime"),
        } : null,
        items: selected.map(({ id, quantity }) => ({ productId: id, quantity })),
      });
      if (!result.ok) return setError(result.error);
      if (!result.data) return setError("No pudimos mostrar el número del pedido. Consultanos antes de volver a enviarlo.");
      setReceipt({ ...result.data, delivery });
      setCart({});
    });
  }

  if (receipt) {
    const whatsapp = whatsappLink(businessPhone, `Hola, hice el pedido #${receipt.number} en Ondulados. Quisiera coordinar la confirmación.`);
    return (
      <section className="card mx-auto max-w-xl space-y-4" aria-labelledby="receipt-title">
        <h2 id="receipt-title" className="text-2xl font-extrabold" role="status">Pedido #{receipt.number} recibido</h2>
        <p>Subtotal de productos: <strong>{formatCurrency(receipt.subtotal)}</strong>.</p>
        <p>Tu pedido todavía no está confirmado. Te contactaremos por WhatsApp para coordinarlo.</p>
        {receipt.delivery && <DeliveryNotice />}
        <div className="flex flex-wrap gap-2">
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-primary">
              <MessageCircle aria-hidden="true" className="h-5 w-5" />
              Escribir por WhatsApp
            </a>
          )}
          <button type="button" className="btn-secondary" onClick={() => setReceipt(undefined)}>Hacer otro pedido</button>
        </div>
      </section>
    );
  }

  if (products.length === 0) {
    return <EmptyState icon={ShoppingBag} title="El catálogo todavía está vacío" description="Volvé más tarde para ver los productos." />;
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="space-y-3" aria-labelledby="products-title">
        <h2 id="products-title" className="text-xl font-extrabold">Catálogo</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {products.map((product) => {
            const quantity = cart[product.id] ?? 0;
            return (
              <li key={product.id} className="card flex flex-col items-start justify-between gap-3">
                <div>
                  {product.category && <p className="text-sm text-fg/70">{product.category}</p>}
                  <h3 className="text-lg font-extrabold">{product.name}</h3>
                  <p className="font-bold">{formatCurrency(product.price)}</p>
                </div>
                <QuantityStepper
                  label={product.name}
                  value={quantity}
                  onDecrement={() => changeQuantity(product.id, -1)}
                  onIncrement={() => changeQuantity(product.id, 1)}
                  disableDecrement={pending || quantity === 0}
                  disableIncrement={pending || quantity >= 999 || (quantity === 0 && selected.length >= MAX_WEB_ORDER_LINES)}
                />
              </li>
            );
          })}
        </ul>
        {selected.length >= MAX_WEB_ORDER_LINES && (
          <p className="text-sm text-fg/80">Podés pedir hasta {MAX_WEB_ORDER_LINES} productos distintos por pedido.</p>
        )}
      </section>

      <form className="card space-y-4" onSubmit={submit} aria-labelledby="checkout-title">
        <h2 id="checkout-title" className="text-xl font-extrabold">Tu pedido</h2>
        {selected.length ? (
          <ul className="space-y-1 text-sm">
            {selected.map(({ id, name, quantity, cents }) => (
              <li key={id} className="flex justify-between gap-2">
                <span>{quantity} × {name}</span>
                <span className="shrink-0">{formatCurrency(cents / 100)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-fg/70">Agregá productos para armar tu pedido.</p>}
        <p aria-live="polite" className="flex justify-between gap-2 border-t border-fg/20 pt-3 font-extrabold">
          <span>Subtotal de productos</span>
          <span>{formatCurrency(subtotal)}</span>
        </p>

        <fieldset className="space-y-3" disabled={pending}>
          <TextField label="Tu nombre" name="customerName" autoComplete="name" required minLength={2} maxLength={100} />
          <TextField label="WhatsApp" name="customerPhone" type="tel" autoComplete="tel" required maxLength={30} hint="Con código de país. Ejemplo: +54 9 11 1234 5678." />
          <div>
            <label htmlFor="order-delivery" className="label">Entrega</label>
            <select id="order-delivery" className="input" value={delivery ? "delivery" : "pickup"} onChange={(event) => setDelivery(event.target.value === "delivery")}>
              <option value="delivery">Delivery</option>
              <option value="pickup">Retiro en local</option>
            </select>
          </div>
          {delivery && (
            <>
              <TextField label="Barrio o localidad" name="deliveryZone" autoComplete="address-level2" required minLength={2} maxLength={80} />
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                <TextField label="Calle" name="street" autoComplete="address-line1" required minLength={2} maxLength={120} />
                <TextField label="Número" name="streetNumber" required maxLength={20} />
              </div>
              <TextField label="Piso o depto (opcional)" name="apartment" autoComplete="address-line2" maxLength={30} />
              <TextField label="Fecha preferida" name="deliveryDate" type="date" min={today} required />
              <TextField label="Hora preferida" name="deliveryTime" type="time" required hint="Hora argentina, sujeta a confirmación por WhatsApp." />
            </>
          )}
        </fieldset>
        {delivery && <DeliveryNotice />}
        {error && <p role="alert" className="field-error">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={pending || selected.length === 0}>
          {pending && <Spinner />}
          Enviar pedido
        </button>
        <p className="text-sm text-fg/70">Sin pago online. Coordinamos y confirmamos por WhatsApp.</p>
      </form>
    </div>
  );
}
