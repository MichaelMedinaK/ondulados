"use client";

import { ArrowRight, Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { adjustStock, setMinStock } from "@/actions/stock";
import { cn } from "@/lib/cn";
import type { ProductDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const PRESETS = [1, 5, 10, 25];

interface Props {
  product: ProductDTO | null;
  onClose: () => void;
}

export function StockAdjustSheet({ product, onClose }: Props) {
  const [delta, setDelta] = useState(0);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const close = () => {
    setDelta(0);
    setError(undefined);
    onClose();
  };

  const stock = product?.stock ?? 0;
  const newStock = stock + delta;
  const invalid = delta === 0 || newStock < 0;

  const apply = () => {
    if (!product) return;
    startTransition(async () => {
      const res = await adjustStock({ productId: product.id, delta });
      if (!res.ok) return setError(res.error);
      toast.success(`${product.name}: stock ${delta > 0 ? "+" : ""}${delta} (ahora ${newStock})`);
      close();
    });
  };

  return (
    <Sheet
      open={product !== null}
      onClose={close}
      title="Ajustar stock"
      description={product?.name}
      footer={
        <button type="button" className="btn-primary w-full" onClick={apply} disabled={invalid || pending}>
          {pending && <Spinner />}
          {delta === 0 ? "Elige una cantidad" : "Confirmar ajuste"}
        </button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-center gap-4 text-3xl font-extrabold tabular-nums">
          <span className="text-fg/70">{stock}</span>
          <ArrowRight aria-hidden="true" className="h-6 w-6 text-fg/50" />
          <span className={cn(newStock < 0 && "text-danger", newStock > stock && "text-primary")}>{newStock}</span>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button type="button" className="btn-icon h-14 w-14 border-2 border-fg/40" onClick={() => setDelta((d) => d - 1)} aria-label="Restar 1">
            <Minus aria-hidden="true" className="h-6 w-6" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            value={delta}
            onChange={(e) => setDelta(Math.trunc(Number(e.target.value)) || 0)}
            className="input h-14 w-28 text-center text-2xl font-extrabold"
            aria-label="Cantidad a sumar o restar"
          />
          <button type="button" className="btn-icon h-14 w-14 border-2 border-fg/40" onClick={() => setDelta((d) => d + 1)} aria-label="Sumar 1">
            <Plus aria-hidden="true" className="h-6 w-6" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PRESETS.map((n) => (
            <button key={`+${n}`} type="button" className="chip justify-center px-0" onClick={() => setDelta((d) => d + n)}>
              +{n}
            </button>
          ))}
          {PRESETS.map((n) => (
            <button key={`-${n}`} type="button" className="chip justify-center px-0" onClick={() => setDelta((d) => d - n)}>
              −{n}
            </button>
          ))}
        </div>

        {newStock < 0 && (
          <p role="alert" className="field-error">No puedes descontar más de lo que hay en stock.</p>
        )}
        {error && <p role="alert" className="alert-error">{error}</p>}

        {product && <MinStockForm key={product.id} product={product} />}
      </div>
    </Sheet>
  );
}

function MinStockForm({ product }: { product: ProductDTO }) {
  const [value, setValue] = useState(String(product.minStock));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const save = () =>
    startTransition(async () => {
      const res = await setMinStock({ productId: product.id, minStock: Number(value) });
      if (!res.ok) return setError(res.error);
      setError(undefined);
      toast.success(`${product.name}: stock mínimo ${Number(value)}.`);
    });

  return (
    <section className="space-y-2 border-t-2 border-fg/15 pt-4">
      <label htmlFor="min-stock" className="label">Stock mínimo (avisa cuando baja de este número)</label>
      <div className="flex gap-2">
        <input
          id="min-stock"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          className="input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="button" className="btn-secondary shrink-0" onClick={save} disabled={pending}>
          {pending && <Spinner />}
          Guardar
        </button>
      </div>
      {error && <p role="alert" className="field-error">{error}</p>}
    </section>
  );
}
