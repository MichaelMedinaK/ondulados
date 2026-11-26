"use client";

import { Banknote, ShoppingCart, Trash2, X } from "lucide-react";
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
  const { open, onClose, lines, form, errors, payment, pending } = props;
  const notesId = useId();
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
        "fixed inset-x-0 bottom-0 z-40 flex max-h-[92dvh] flex-col rounded-t-2xl border-2 border-fg/25 bg-bg shadow-card transition-[transform,visibility] duration-200 md:mx-auto md:max-w-xl",
        "xl:visible xl:sticky xl:bottom-auto xl:top-6 xl:mx-0 xl:max-h-[calc(100dvh-3rem)] xl:max-w-none xl:translate-y-0 xl:rounded-xl xl:bg-surface",
        open ? "visible translate-y-0" : "invisible translate-y-full",
      )}
    >
      <form onSubmit={props.onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b-2 border-fg/15 px-4 py-3">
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

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          <section aria-label="Productos del pedido">
            {lines.length === 0 ? (
              <p className={cn("rounded-lg border-2 border-dashed px-3 py-4 text-center text-sm", errors.items ? "border-danger text-danger" : "border-fg/30 text-fg/70")}>
                {errors.items ?? "Toca un producto del menú para agregarlo."}
              </p>
            ) : (
              <ul className="divide-y-2 divide-fg/10">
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

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-fg/70">Cliente</legend>
            <TextField label="Nombre" autoComplete="off" list="sale-customers" {...bind("customerName", "customerName")} />
            <datalist id="sale-customers">
              {props.customerNames.map((n) => <option key={n} value={n} />)}
            </datalist>
            <TextField label="Teléfono (opcional)" type="tel" inputMode="tel" autoComplete="off" {...bind("customerPhone")} />
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-fg/70">Dirección de entrega</legend>
            <TextField label="Calle" autoComplete="off" {...bind("street", "address.street")} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Número" inputMode="numeric" autoComplete="off" {...bind("streetNumber", "address.streetNumber")} />
              <TextField label="Piso / Depto" autoComplete="off" {...bind("apartment")} />
            </div>
            <TextField label="Ciudad / barrio (opcional)" autoComplete="off" {...bind("city")} />
            <div>
              <label htmlFor={notesId} className="label">Referencia para el repartidor (opcional)</label>
              <textarea
                id={notesId}
                rows={2}
                className="input"
                placeholder="Timbre, color de puerta, entre calles..."
                value={form.notes}
                onChange={(e) => props.onField("notes", e.target.value)}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-fg/70">Método de pago</legend>
            <div className="grid grid-cols-3 gap-2" role="radiogroup">
              {PAYMENT_METHODS.map((m) => {
                const Icon = PAYMENT_ICON[m];
                const selected = payment === m;
                return (
                  <label
                    key={m}
                    className={cn(
                      "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 text-center text-xs font-bold transition active:scale-[0.97] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                      selected ? "border-primary bg-primary text-on-primary" : "border-fg/40 hover:bg-fg/10",
                    )}
                  >
                    <input type="radio" name="payment" value={m} checked={selected} onChange={() => props.onPayment(m)} className="sr-only" />
                    <Icon aria-hidden="true" className="h-5 w-5" />
                    {PAYMENT_METHOD_LABEL[m]}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <TextField
            label="Costo de envío"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={props.deliveryFee}
            error={errors.deliveryFee}
            onChange={(e) => props.onDeliveryFee(e.target.value)}
          />
        </div>

        <footer className="space-y-3 border-t-2 border-fg/15 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between text-fg/80">
              <dt>Subtotal</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(props.subtotal)}</dd>
            </div>
            <div className="flex justify-between text-fg/80">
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
            {pending ? "Registrando..." : "Confirmar pedido"}
          </button>
        </footer>
      </form>
    </aside>
  );
}
