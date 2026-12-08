"use client";

import { Banknote, ShoppingBag, ShoppingCart, Trash2, Truck, X } from "lucide-react";
import { useId } from "react";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import type { ProductDTO } from "@/types";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { Spinner } from "@/components/ui/Spinner";
import { TextField } from "@/components/ui/Field";
import { PAYMENT_ICON } from "./order-ui";
import { saleLimitOf } from "./product-ui";

export interface SaleFormState {
  customerName: string;
  customerPhone: string;
  street: string;
  streetNumber: string;
  apartment: string;
  city: string;
  notes: string;
}

export interface TicketLine {
  product: ProductDTO;
  quantity: number;
  total: number;
}

export type DeliveryMode = "delivery" | "pickup";

interface Props {
  open: boolean;
  onClose: () => void;
  lines: TicketLine[];
  form: SaleFormState;
  onField: (key: keyof SaleFormState, value: string) => void;
  customerNames: string[];
  payment: PaymentMethod;
  onPayment: (method: PaymentMethod) => void;
  deliveryFee: string;
  onDeliveryFee: (value: string) => void;
  deliveryMode: DeliveryMode;
  onDeliveryMode: (mode: DeliveryMode) => void;
  subtotal: number;
  fee: number;
  total: number;
  errors: Record<string, string | undefined>;
  serverError?: string;
  pending: boolean;
  onQuantity: (product: ProductDTO, quantity: number) => void;
  onClear: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

// Panel fijo en escritorio y bottom-sheet en móvil (una sola instancia, solo cambia el estilo).
export function SaleTicket(props: Props) {
  const { open, onClose, lines, form, errors, payment, pending, deliveryMode } = props;
  const notesId = useId();
  const customerListId = useId();
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const bind = (key: keyof SaleFormState, errorKey?: string) => ({
    value: form[key],
    error: errorKey ? errors[errorKey] : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => props.onField(key, e.target.value),
  });

  return (
    <aside
      id="ticket"
      aria-label="Ticket del pedido"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl border border-border/10 bg-surface shadow-card transition-[transform,visibility] duration-200 md:mx-auto md:max-w-xl",
        "xl:visible xl:sticky xl:bottom-auto xl:top-6 xl:mx-0 xl:max-h-[calc(100dvh-12rem)] xl:max-w-none xl:translate-y-0 xl:rounded-xl",
        open ? "visible translate-y-0" : "invisible translate-y-full",
      )}
    >
      <form onSubmit={props.onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/10 px-4 py-2">
          <h3 className="flex items-center gap-2 text-lg font-extrabold">
            <ShoppingCart aria-hidden="true" className="h-5 w-5" />
            Pedido
            {itemCount > 0 && <span className="badge bg-amber text-brown">{itemCount}</span>}
          </h3>
          <div className="flex gap-1">
            {lines.length > 0 && (
              <button type="button" className="btn-ghost px-3" onClick={props.onClear}>
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                Vaciar
              </button>
            )}
            <button type="button" className="btn-icon xl:hidden" onClick={onClose} aria-label="Cerrar pedido">
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
          <section aria-label="Productos del pedido">
            {lines.length === 0 ? (
              <p className={cn("rounded-lg border border-dashed px-3 py-3 text-center text-sm", errors.items ? "border-danger text-danger" : "border-border/20 text-muted")}>
                {errors.items ?? "Toca un producto del menú para agregarlo."}
              </p>
            ) : (
              <ul className="divide-y divide-border/10">
                {lines.map(({ product, quantity, total }) => (
                  <li key={product.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                    <p className="min-w-0 flex-1 font-bold leading-tight">{product.name}</p>
                    <p className="font-extrabold tabular-nums">{formatCurrency(total)}</p>
                    <QuantityStepper
                      value={quantity}
                      label={product.name}
                      onDecrement={() => props.onQuantity(product, quantity - 1)}
                      onIncrement={() => props.onQuantity(product, quantity + 1)}
                      disableIncrement={quantity >= saleLimitOf(product)}
                      className="w-full justify-between"
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Tipo de entrega</legend>
            <div className="grid grid-cols-2 gap-2">
              {([
                { value: "delivery", label: "Delivery", icon: Truck },
                { value: "pickup", label: "Retiro en local", icon: ShoppingBag },
              ] as const).map(({ value, label, icon: Icon }) => (
                <label key={value} className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                  deliveryMode === value ? "border-fg/40 bg-fg/10 text-fg" : "border-border/10 text-muted hover:bg-fg/5",
                )}>
                  <input type="radio" name="delivery-mode" value={value} checked={deliveryMode === value} onChange={() => props.onDeliveryMode(value)} className="sr-only" />
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Cliente</legend>
            <div className="grid gap-3 min-[380px]:grid-cols-2">
              <TextField label="Nombre" autoComplete="off" list={customerListId} {...bind("customerName", "customerName")} />
              <TextField label="Teléfono (opcional)" type="tel" inputMode="tel" autoComplete="off" {...bind("customerPhone", "customerPhone")} />
            </div>
            <datalist id={customerListId}>
              {props.customerNames.map((n) => <option key={n} value={n} />)}
            </datalist>
          </fieldset>

          {deliveryMode === "delivery" && (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Dirección de entrega</legend>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
                <TextField label="Calle" autoComplete="off" {...bind("street", "address.street")} />
                <TextField label="Número" inputMode="numeric" autoComplete="off" {...bind("streetNumber", "address.streetNumber")} />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
                <TextField label="Piso / Depto" autoComplete="off" {...bind("apartment", "address.apartment")} />
                <TextField label="Ciudad / barrio (opcional)" autoComplete="off" {...bind("city", "address.city")} />
              </div>
              <div>
                <label htmlFor={notesId} className="label">Referencia para el repartidor (opcional)</label>
                <textarea
                  id={notesId}
                  rows={1}
                  className={cn("input", errors["address.notes"] && "input-invalid")}
                  placeholder="Timbre, color de puerta, entre calles..."
                  value={form.notes}
                  onChange={(e) => props.onField("notes", e.target.value)}
                  aria-invalid={!!errors["address.notes"]}
                  aria-describedby={errors["address.notes"] ? `${notesId}-error` : undefined}
                />
                {errors["address.notes"] && <p id={`${notesId}-error`} role="alert" className="field-error">{errors["address.notes"]}</p>}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Método de pago</legend>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((m) => {
                const Icon = PAYMENT_ICON[m];
                const selected = payment === m;
                return (
                  <label
                    key={m}
                    className={cn(
                      "flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center text-xs font-semibold transition active:scale-[0.97] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                      selected ? "border-fg/40 bg-fg/10 text-fg" : "border-border/10 text-muted hover:bg-fg/5",
                    )}
                  >
                    <input type="radio" name="payment" value={m} checked={selected} onChange={() => props.onPayment(m)} className="sr-only" />
                    <Icon aria-hidden="true" className="h-4 w-4" />
                    {PAYMENT_METHOD_LABEL[m]}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {deliveryMode === "delivery" && <TextField
            label="Costo de envío"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={props.deliveryFee}
            error={errors.deliveryFee}
            onChange={(e) => props.onDeliveryFee(e.target.value)}
          />}
        </div>

        <footer className="sticky bottom-0 z-10 shrink-0 space-y-2 border-t border-border/10 bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between text-muted">
              <dt>Subtotal</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(props.subtotal)}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>Envío</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(props.fee)}</dd>
            </div>
            <div className="flex items-baseline justify-between pt-1">
              <dt className="text-base font-extrabold">Total</dt>
              <dd className="text-3xl font-extrabold tabular-nums">{formatCurrency(props.total)}</dd>
            </div>
          </dl>
          {props.serverError && (
            <p role="alert" className="alert-error">{props.serverError}</p>
          )}
          <button type="submit" className="btn-primary h-12 w-full text-base" disabled={pending}>
            {pending ? <Spinner className="h-5 w-5" /> : <Banknote aria-hidden="true" className="h-5 w-5" />}
            {pending ? "Registrando..." : "Confirmar venta"}
          </button>
        </footer>
      </form>
    </aside>
  );
}
