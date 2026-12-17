"use client";

import { useState, useTransition } from "react";
import { saveProduct } from "@/actions/stock";
import { cn } from "@/lib/cn";
import { round2 } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { ProductDTO, StockItemDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface FormValues {
  name: string;
  category: string;
  cost: string;
  price: string;
  stockItemId: string;
  packUnits: string;
  isActive: boolean;
}

const toForm = (p: ProductDTO | null): FormValues => ({
  name: p?.name ?? "",
  category: p?.category ?? "",
  cost: p?.unitCost === null || p?.unitCost === undefined ? "" : String(p.unitCost),
  price: p ? String(p.price) : "",
  stockItemId: p?.stockItemId ?? "",
  packUnits: String(p?.packUnits ?? 1),
  isActive: p?.isActive ?? true,
});

interface Props {
  // "new" crea; un producto edita; null mantiene el formulario cerrado.
  target: ProductDTO | "new" | null;
  categories: string[];
  stockItems: StockItemDTO[];
  onClose: () => void;
}

export function ProductFormSheet({ target, onClose, categories, stockItems }: Props) {
  const product = target === "new" || target === null ? null : target;
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={product ? "Editar producto" : "Nuevo producto"}
      description={product?.name}
    >
      {target !== null && (
        <ProductForm key={product?.id ?? "new"} product={product} categories={categories} stockItems={stockItems} onClose={onClose} />
      )}
    </Sheet>
  );
}

function ProductForm({
  product,
  categories,
  stockItems,
  onClose,
}: {
  product: ProductDTO | null;
  categories: string[];
  stockItems: StockItemDTO[];
  onClose: () => void;
}) {
  const [values, setValues] = useState<FormValues>(toForm(product));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const cost = values.cost.trim() === "" ? null : Number(values.cost);
  const price = Number(values.price) || 0;
  const isCombo = !!product?.components.length;
  const derivedCost = isCombo || !!product?.recipeId;
  const packUnits = Number(values.packUnits);
  const stockItem = stockItems.find((item) => item.id === values.stockItemId);
  const available = isCombo
    ? product?.available
    : stockItem && Number.isInteger(packUnits) && packUnits > 0 ? Math.floor(stockItem.stock / packUnits) : undefined;
  const profit = cost !== null ? round2(price - cost) : null;
  const profitPercent = cost && profit !== null ? round2((profit / cost) * 100) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveProduct({
        id: product?.id,
        name: values.name,
        category: values.category,
        sku: product?.sku ?? "",
        unit: product?.unit ?? "u",
        isActive: values.isActive,
        autoPrice: false,
        price,
        manualCost: cost,
        stockItemId: isCombo ? null : values.stockItemId,
        packUnits,
        // Datos avanzados que este formulario no toca: se conservan tal cual.
        targetMarginPercent: product?.targetMarginPercent ?? null,
        priceWholesale: product?.priceWholesale ?? null,
        priceFrozenStores: product?.priceFrozenStores ?? null,
        priceMercadoPago: product?.priceMercadoPago ?? null,
        components: product?.components.map((c) => ({ productId: c.productId, quantity: c.quantity })) ?? [],
      });
      if (!res.ok) return setError(res.error);
      toast.success(product ? "Producto actualizado." : "Producto creado.");
      onClose();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="p-name" className="label">Producto</label>
        <input id="p-name" required autoFocus className="input" placeholder="Tequeños de queso x12" value={values.name} onChange={(e) => set("name", e.target.value)} />
      </div>

      <div>
        <label htmlFor="p-category" className="label">Categoría (opcional)</label>
        <input id="p-category" list="p-categories" className="input" placeholder="Tequeños" value={values.category} onChange={(e) => set("category", e.target.value)} />
        <datalist id="p-categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
        <p className="mt-1 text-xs text-fg/70">Elegí una existente o escribí el nombre de una nueva categoría.</p>
      </div>

      {!isCombo && (
        <div className="space-y-3">
          <div>
            <label htmlFor="p-stock-item" className="label">Artículo de stock</label>
            <select id="p-stock-item" required className="input" value={values.stockItemId} onChange={(e) => set("stockItemId", e.target.value)}>
              <option value="">Seleccioná un artículo</option>
              {stockItems.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.stock} u.)</option>)}
            </select>
            {stockItems.length === 0 && <p className="mt-1 text-sm text-fg/70">Primero creá un artículo en Stock.</p>}
            {product?.stockItemId && values.stockItemId !== product.stockItemId && (
              <p className="mt-1 text-sm text-fg/70">Cambiar el vínculo no transfiere unidades. Ajustá ambos artículos en Stock si corresponde.</p>
            )}
          </div>
          <div>
            <label htmlFor="p-pack-units" className="label">Unidades por presentación</label>
            <input id="p-pack-units" type="number" inputMode="numeric" min={1} max={10000} step={1} required className="input" value={values.packUnits} onChange={(e) => set("packUnits", e.target.value)} />
          </div>
        </div>
      )}
      {available !== undefined && <p className="text-sm font-semibold">Presentaciones disponibles: {available}</p>}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="p-cost" className="label">Costo real por presentación</label>
          <input id="p-cost" type="number" inputMode="decimal" min={0} step="0.01" readOnly={derivedCost} className="input" value={values.cost} onChange={(e) => set("cost", e.target.value)} />
        </div>
        <div>
          <label htmlFor="p-price" className="label">Precio de venta</label>
          <input id="p-price" type="number" inputMode="decimal" min={0} step="0.01" required className="input" value={values.price} onChange={(e) => set("price", e.target.value)} />
        </div>
      </div>

      {profit !== null && (
        <dl className="space-y-1 rounded-lg bg-fg/10 p-3 text-sm font-semibold">
          <div className="flex justify-between gap-2">
            <dt className="text-fg/70">Ganancia por presentación</dt>
            <dd className={cn("tabular-nums", profit < 0 && "text-danger")}>
              {formatCurrency(profit)}
              {profitPercent !== null && ` (${profitPercent}%)`}
            </dd>
          </div>
        </dl>
      )}

      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-primary" checked={values.isActive} onChange={(e) => set("isActive", e.target.checked)} />
        Disponible para la venta
      </label>

      {error && <p role="alert" className="alert-error">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={pending || (!isCombo && stockItems.length === 0)}>
          {pending && <Spinner />}
          {pending ? "Guardando..." : "Guardar"}
        </button>
      </div>
    </form>
  );
}