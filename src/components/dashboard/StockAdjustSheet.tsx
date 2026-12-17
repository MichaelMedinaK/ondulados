"use client";

import { ArrowRight, Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { adjustStock, createStockItem, setMinStock } from "@/actions/stock";
import { cn } from "@/lib/cn";
import type { StockItemDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const PRESETS = [1, 5, 10, 25];

interface Props {
  item: StockItemDTO | null;
  onClose: () => void;
}

export function StockAdjustSheet({ item, onClose }: Props) {
  const [delta, setDelta] = useState(0);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const close = () => {
    setDelta(0);
    setError(undefined);
    onClose();
  };

  const stock = item?.stock ?? 0;
  const newStock = stock + delta;
  const invalid = delta === 0 || newStock < 0;

  const apply = () => {
    if (!item) return;
    startTransition(async () => {
      const res = await adjustStock({ stockItemId: item.id, delta });
      if (!res.ok) return setError(res.error);
      toast.success(`${item.name}: ${delta > 0 ? "+" : ""}${delta} unidades.`);
      close();
    });
  };

  return (
    <Sheet
      open={item !== null}
      onClose={close}
      title="Ajustar stock"
      description={item?.name}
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

        {item && <MinStockForm key={item.id} item={item} />}
      </div>
    </Sheet>
  );
}

function MinStockForm({ item }: { item: StockItemDTO }) {
  const [value, setValue] = useState(String(item.minStock));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const save = () =>
    startTransition(async () => {
      const res = await setMinStock({ stockItemId: item.id, minStock: Number(value) });
      if (!res.ok) return setError(res.error);
      setError(undefined);
      toast.success(`${item.name}: stock mínimo ${Number(value)}.`);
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

export function StockItemFormSheet({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(undefined);
    startTransition(async () => {
      const res = await createStockItem({
        name: String(form.get("name")),
        stock: form.get("stock"),
        minStock: form.get("minStock"),
      });
      if (!res.ok) return setError(res.error);
      toast.success("Artículo de stock creado.");
      onClose();
    });
  };

  return (
    <Sheet open onClose={onClose} title="Nuevo artículo de stock" description="Cargá las unidades físicas, no la cantidad de paquetes.">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="stock-name" className="label">Nombre</label>
          <input id="stock-name" name="name" autoFocus required maxLength={120} className="input" placeholder="Tequeños de queso" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="stock-initial" className="label">Unidades iniciales</label>
            <input id="stock-initial" name="stock" type="number" min={0} max={1000000} step={1} required defaultValue={0} className="input" />
          </div>
          <div>
            <label htmlFor="stock-minimum" className="label">Stock mínimo</label>
            <input id="stock-minimum" name="minStock" type="number" min={0} step={1} required defaultValue={0} className="input" />
          </div>
        </div>
        {error && <p role="alert" className="alert-error">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending && <Spinner />}
          Crear artículo
        </button>
      </form>
    </Sheet>
  );
}
