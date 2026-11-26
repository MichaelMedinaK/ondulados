"use client";

import { useState, useTransition } from "react";
import { saveIngredient } from "@/actions/costing";
import { INGREDIENT_KINDS, INGREDIENT_KIND_LABEL, INGREDIENT_UNITS } from "@/lib/constants";
import type { IngredientKind } from "@/lib/constants";
import { unitCostOf } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface FormValues {
  name: string;
  kind: IngredientKind;
  unit: string;
  packSize: string;
  packPrice: string;
  stock: string;
  minStock: string;
  isActive: boolean;
}

const EMPTY: FormValues = {
  name: "",
  kind: "INSUMO",
  unit: "g",
  packSize: "1000",
  packPrice: "",
  stock: "0",
  minStock: "0",
  isActive: true,
};

const toForm = (i: IngredientDTO): FormValues => ({
  name: i.name,
  kind: i.kind,
  unit: i.unit,
  packSize: String(i.packSize),
  packPrice: String(i.packPrice),
  stock: String(i.stock),
  minStock: String(i.minStock),
  isActive: i.isActive,
});

interface Props {
  target: IngredientDTO | "new" | null;
  onClose: () => void;
}

export function IngredientFormSheet({ target, onClose }: Props) {
  const ingredient = target === "new" || target === null ? null : target;
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={ingredient ? "Editar insumo" : "Nuevo insumo"}
      description={ingredient?.name ?? "Cargá el lote de compra y el sistema calcula el costo por unidad."}
    >
      {target !== null && (
        <IngredientForm key={ingredient?.id ?? "new"} ingredient={ingredient} onClose={onClose} />
      )}
    </Sheet>
  );
}

function IngredientForm({
  ingredient,
  onClose,
}: {
  ingredient: IngredientDTO | null;
  onClose: () => void;
}) {
  const [values, setValues] = useState<FormValues>(ingredient ? toForm(ingredient) : EMPTY);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const unitCost = unitCostOf({
    packSize: Number(values.packSize) || 0,
    packPrice: Number(values.packPrice) || 0,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveIngredient({
        ...values,
        id: ingredient?.id,
        packSize: Number(values.packSize),
        packPrice: Number(values.packPrice),
        stock: Number(values.stock),
        minStock: Number(values.minStock),
      });
      if (!res.ok) return setError(res.error);
      toast.success(ingredient ? "Insumo actualizado." : "Insumo creado.");
      onClose();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="i-name" className="label">Nombre</label>
        <input id="i-name" required autoFocus className="input" value={values.name} onChange={(e) => set("name", e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="i-kind" className="label">Tipo</label>
          <select id="i-kind" className="input" value={values.kind} onChange={(e) => set("kind", e.target.value as IngredientKind)}>
            {INGREDIENT_KINDS.map((k) => (
              <option key={k} value={k}>{INGREDIENT_KIND_LABEL[k]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="i-unit" className="label">Unidad de uso</label>
          <input id="i-unit" required list="i-units" className="input" value={values.unit} onChange={(e) => set("unit", e.target.value)} />
          <datalist id="i-units">
            {INGREDIENT_UNITS.map((u) => <option key={u} value={u} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="i-pack-size" className="label">Contenido del lote</label>
          <input id="i-pack-size" type="number" inputMode="decimal" min={0.001} step="0.001" required className="input" value={values.packSize} onChange={(e) => set("packSize", e.target.value)} />
          <p className="mt-1 text-xs text-fg/70">En {values.unit || "unidades"}: 1000 g, 1 l, 30 u...</p>
        </div>
        <div>
          <label htmlFor="i-pack-price" className="label">Precio del lote</label>
          <input id="i-pack-price" type="number" inputMode="decimal" min={0} step="0.01" required className="input" value={values.packPrice} onChange={(e) => set("packPrice", e.target.value)} />
        </div>
      </div>

      <p className="rounded-lg bg-fg/10 px-3 py-2 text-sm font-semibold">
        Costo por {values.unit || "unidad"}:{" "}
        <span className="tabular-nums">{formatCurrency(unitCost)}</span>
      </p>

      <div className="grid grid-cols-2 gap-3">
        {!ingredient && (
          <div>
            <label htmlFor="i-stock" className="label">Existencia inicial</label>
            <input id="i-stock" type="number" inputMode="decimal" min={0} step="0.001" className="input" value={values.stock} onChange={(e) => set("stock", e.target.value)} />
          </div>
        )}
        <div>
          <label htmlFor="i-min" className="label">Existencia mínima</label>
          <input id="i-min" type="number" inputMode="decimal" min={0} step="0.001" className="input" value={values.minStock} onChange={(e) => set("minStock", e.target.value)} />
        </div>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-primary" checked={values.isActive} onChange={(e) => set("isActive", e.target.checked)} />
        Insumo en uso
      </label>

      {error && <p role="alert" className="alert-error">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending && <Spinner />}
          {pending ? "Guardando..." : "Guardar"}
        </button>
      </div>
    </form>
  );
}
