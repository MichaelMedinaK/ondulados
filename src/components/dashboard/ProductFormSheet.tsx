"use client";

import { useState, useTransition } from "react";
import { saveProduct } from "@/actions/stock";
import { priceBreakdown } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { ProductDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface FormValues {
  name: string;
  sku: string;
  category: string;
  unit: string;
  price: string;
  stock: string;
  minStock: string;
  isActive: boolean;
  autoPrice: boolean;
}

const EMPTY: FormValues = {
  name: "",
  sku: "",
  category: "",
  unit: "u",
  price: "",
  stock: "0",
  minStock: "0",
  isActive: true,
  autoPrice: false,
};

const toForm = (p: ProductDTO): FormValues => ({
  name: p.name,
  sku: p.sku ?? "",
  category: p.category ?? "",
  unit: p.unit,
  price: String(p.price),
  stock: String(p.stock),
  minStock: String(p.minStock),
  isActive: p.isActive,
  autoPrice: p.autoPrice,
});

interface Props {
  // "new" crea; un producto edita; null mantiene el formulario cerrado.
  target: ProductDTO | "new" | null;
  categories: string[];
  onClose: () => void;
}

export function ProductFormSheet({ target, categories, onClose }: Props) {
  const product = target === "new" || target === null ? null : target;
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={product ? "Editar producto" : "Nuevo producto"}
      description={product?.name}
    >
      {target !== null && (
        <ProductForm key={product?.id ?? "new"} product={product} categories={categories} onClose={onClose} />
      )}
    </Sheet>
  );
}

function ProductForm({
  product,
  categories,
  onClose,
}: {
  product: ProductDTO | null;
  categories: string[];
  onClose: () => void;
}) {
  const [values, setValues] = useState<FormValues>(product ? toForm(product) : EMPTY);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const unitCost = product?.unitCost ?? null;
  const suggestedPrice = product?.suggestedPrice ?? null;
  const effectivePrice =
    values.autoPrice && suggestedPrice !== null ? suggestedPrice : Number(values.price) || 0;
  const margin = unitCost !== null ? priceBreakdown(effectivePrice, unitCost) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveProduct({
        ...values,
        id: product?.id,
        price: effectivePrice,
        stock: Number(values.stock),
        minStock: Number(values.minStock),
      });
      if (!res.ok) return setError(res.error);
      toast.success(product ? "Producto actualizado." : "Producto creado.");
      onClose();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="p-name" className="label">Nombre</label>
        <input id="p-name" required autoFocus className="input" value={values.name} onChange={(e) => set("name", e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="p-price" className="label">Precio</label>
          <input
            id="p-price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            required
            disabled={values.autoPrice && suggestedPrice !== null}
            className="input"
            value={values.autoPrice && suggestedPrice !== null ? suggestedPrice : values.price}
            onChange={(e) => set("price", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="p-unit" className="label">Unidad</label>
          <input id="p-unit" required className="input" value={values.unit} onChange={(e) => set("unit", e.target.value)} />
        </div>
        {!product && (
          <div>
            <label htmlFor="p-stock" className="label">Stock inicial</label>
            <input id="p-stock" type="number" inputMode="numeric" min={0} step={1} className="input" value={values.stock} onChange={(e) => set("stock", e.target.value)} />
          </div>
        )}
        <div>
          <label htmlFor="p-min" className="label">Stock mínimo</label>
          <input id="p-min" type="number" inputMode="numeric" min={0} step={1} className="input" value={values.minStock} onChange={(e) => set("minStock", e.target.value)} />
        </div>
        <div>
          <label htmlFor="p-category" className="label">Categoría</label>
          <input id="p-category" list="p-categories" className="input" value={values.category} onChange={(e) => set("category", e.target.value)} />
          <datalist id="p-categories">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="p-sku" className="label">SKU</label>
          <input id="p-sku" className="input" value={values.sku} onChange={(e) => set("sku", e.target.value)} />
        </div>
      </div>

      {unitCost !== null && suggestedPrice !== null ? (
        <section className="space-y-2 rounded-lg bg-fg/10 p-3">
          <dl className="space-y-1 text-sm font-semibold">
            <div className="flex justify-between gap-2">
              <dt className="text-fg/70">Costo por unidad (receta)</dt>
              <dd className="tabular-nums">{formatCurrency(unitCost)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-fg/70">Precio sugerido</dt>
              <dd className="tabular-nums">{formatCurrency(suggestedPrice)}</dd>
            </div>
            {margin && (
              <div className="flex justify-between gap-2">
                <dt className="text-fg/70">Ganancia por unidad</dt>
                <dd className="tabular-nums">
                  {formatCurrency(margin.profit)} ({margin.marginPercent}% de margen)
                </dd>
              </div>
            )}
          </dl>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={values.autoPrice}
              onChange={(e) => set("autoPrice", e.target.checked)}
            />
            Calcular el precio solo desde la receta
          </label>
        </section>
      ) : (
        product && (
          <p className="rounded-lg bg-fg/10 px-3 py-2 text-xs font-semibold text-fg/80">
            Sin receta cargada: el precio es manual. Creá su receta en la pestaña Recetas para costearlo.
          </p>
        )
      )}

      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-primary" checked={values.isActive} onChange={(e) => set("isActive", e.target.checked)} />
        Disponible para la venta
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
