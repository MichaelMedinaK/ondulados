"use client";

import { ArrowRight, Minus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { adjustIngredientStock } from "@/actions/costing";
import { cn } from "@/lib/cn";
import { round2 } from "@/lib/costing";
import type { IngredientDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface Props {
  ingredient: IngredientDTO | null;
  onClose: () => void;
}

export function IngredientAdjustSheet({ ingredient, onClose }: Props) {
  const [delta, setDelta] = useState(0);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const close = () => {
    setDelta(0);
    setError(undefined);
    onClose();
  };

  const stock = ingredient?.stock ?? 0;
  const packSize = ingredient?.packSize ?? 1;
  const newStock = round2(stock + delta);
  const invalid = delta === 0 || newStock < 0;

  const apply = () => {
    if (!ingredient) return;
    startTransition(async () => {
      const res = await adjustIngredientStock({ ingredientId: ingredient.id, delta });
      if (!res.ok) return setError(res.error);
      toast.success(`${ingredient.name}: ahora ${newStock} ${ingredient.unit}`);
      close();
    });
  };

  return (
    <Sheet
      open={ingredient !== null}
      onClose={close}
      title="Cargar o ajustar insumo"
      description={ingredient ? `${ingredient.name} · se mide en ${ingredient.unit}` : undefined}
      footer={
        <button type="button" className="btn-primary w-full" onClick={apply} disabled={invalid || pending}>
          {pending && <Spinner />}
          {delta === 0 ? "Elige una cantidad" : "Confirmar ajuste"}
        </button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-center gap-4 text-2xl font-extrabold tabular-nums">
          <span className="text-fg/70">{stock}</span>
          <ArrowRight aria-hidden="true" className="h-6 w-6 text-fg/50" />
          <span className={cn(newStock < 0 && "text-danger", newStock > stock && "text-primary")}>
            {newStock} <span className="text-base font-semibold text-fg/70">{ingredient?.unit}</span>
          </span>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button type="button" className="btn-icon h-14 w-14 border-2 border-fg/40" onClick={() => setDelta((d) => round2(d - packSize))} aria-label="Restar un lote">
            <Minus aria-hidden="true" className="h-6 w-6" />
          </button>
          <input
            type="number"
            inputMode="decimal"
            step="0.001"
            value={delta}
            onChange={(e) => setDelta(Number(e.target.value) || 0)}
            className="input h-14 w-32 text-center text-xl font-extrabold"
            aria-label="Cantidad a sumar o restar"
          />
          <button type="button" className="btn-icon h-14 w-14 border-2 border-fg/40" onClick={() => setDelta((d) => round2(d + packSize))} aria-label="Sumar un lote">
            <Plus aria-hidden="true" className="h-6 w-6" />
          </button>
        </div>

        <p className="text-center text-sm text-fg/70">
          Los botones suman o restan un lote completo ({packSize} {ingredient?.unit}).
        </p>

        {newStock < 0 && (
          <p role="alert" className="field-error">No puedes descontar más de lo que hay cargado.</p>
        )}
        {error && <p role="alert" className="alert-error">{error}</p>}
      </div>
    </Sheet>
  );
}
