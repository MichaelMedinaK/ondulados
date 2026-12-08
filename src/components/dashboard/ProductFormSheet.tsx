"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { saveProduct } from "@/actions/stock";
import { INGREDIENT_KIND_LABEL } from "@/lib/constants";
import {
  computeRecipeCost,
  priceBreakdown,
  suggestPrice,
  type IngredientCost,
  type PricingRules,
} from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, ProductDTO, RecipeDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface FormValues {
  name: string;
  sku: string;
  category: string;
  unit: string;
  price: string;
  isActive: boolean;
  autoPrice: boolean;
}

const EMPTY: FormValues = {
  name: "",
  sku: "",
  category: "",
  unit: "u",
  price: "",
  isActive: true,
  autoPrice: false,
};

const toForm = (p: ProductDTO): FormValues => ({
  name: p.name,
  sku: p.sku ?? "",
  category: p.category ?? "",
  unit: p.unit,
  price: String(p.price),
  isActive: p.isActive,
  autoPrice: p.autoPrice,
});

interface RecipeRow {
  ingredientId: string;
  quantity: string;
}

interface Props {
  // "new" crea; un producto edita; null mantiene el formulario cerrado.
  target: ProductDTO | "new" | null;
  categories: string[];
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  rules: PricingRules;
  onClose: () => void;
}

export function ProductFormSheet({ target, onClose, ...rest }: Props) {
  const product = target === "new" || target === null ? null : target;
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={product ? "Editar producto" : "Nuevo producto"}
      description={product?.name}
    >
      {target !== null && <ProductForm key={product?.id ?? "new"} product={product} onClose={onClose} {...rest} />}
    </Sheet>
  );
}

function ProductForm({
  product,
  categories,
  ingredients,
  recipes,
  rules,
  onClose,
}: Omit<Props, "target"> & { product: ProductDTO | null }) {
  const current = product ? recipes.find((r) => r.productId === product.id) : undefined;

  const [values, setValues] = useState<FormValues>(product ? toForm(product) : EMPTY);
  const [yieldQty, setYieldQty] = useState(String(current?.yieldQty ?? 1));
  const [baseRecipeId, setBaseRecipeId] = useState(current?.baseRecipeId ?? "");
  const [rows, setRows] = useState<RecipeRow[]>(
    current?.items.map((i) => ({ ingredientId: i.ingredientId, quantity: String(i.quantity) })) ?? [],
  );
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const setRow = (index: number, patch: Partial<RecipeRow>) =>
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const available = useMemo(() => ingredients.filter((i) => i.isActive), [ingredients]);
  const baseOptions = recipes.filter((r) => !r.productId);
  const costMap = useMemo(
    () =>
      new Map<string, IngredientCost>(
        ingredients.map((i) => [
          i.id,
          { id: i.id, name: i.name, unit: i.unit, kind: i.kind, packSize: i.packSize, packPrice: i.packPrice },
        ]),
      ),
    [ingredients],
  );

  const items = rows
    .filter((r) => r.ingredientId && Number(r.quantity) > 0)
    .map((r) => ({ ingredientId: r.ingredientId, quantity: Number(r.quantity) }));
  const base = baseOptions.find((r) => r.id === baseRecipeId);
  const hasRecipe = items.length > 0 || !!base;

  const cost = computeRecipeCost(
    {
      yieldQty: Number(yieldQty) || 1,
      items,
      base: base && { yieldQty: base.yieldQty, items: base.items },
    },
    costMap,
  );
  const unitCost = hasRecipe ? cost.unitCost : null;
  const suggestedPrice = hasRecipe ? suggestPrice(cost.unitCost, rules) : null;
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
        recipe: hasRecipe ? { yieldQty: Number(yieldQty), baseRecipeId: baseRecipeId || null, items } : null,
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

      <section className="space-y-3 rounded-lg border-2 border-fg/15 p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold">Ingredientes</h3>
            <p className="text-xs text-fg/70">
              Cuánto lleva de cada uno. El costo se calcula con el precio de tus materias primas.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary shrink-0"
            onClick={() => setRows((rs) => [...rs, { ingredientId: "", quantity: "" }])}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Agregar
          </button>
        </div>

        {available.length === 0 && (
          <p className="text-xs font-semibold text-fg/80">
            Primero carga tus materias primas en la pestaña Recetas.
          </p>
        )}

        <ul className="space-y-2">
          {rows.map((row, index) => {
            const ingredient = ingredients.find((i) => i.id === row.ingredientId);
            const lineCost = ingredient ? ingredient.unitCost * (Number(row.quantity) || 0) : 0;
            const taken = new Set(rows.filter((_, i) => i !== index).map((r) => r.ingredientId));
            return (
              <li key={index} className="flex flex-wrap items-end gap-2">
                <div className="min-w-[8rem] flex-1">
                  <label htmlFor={`p-ing-${index}`} className="sr-only">Ingrediente</label>
                  <select
                    id={`p-ing-${index}`}
                    className="input"
                    value={row.ingredientId}
                    onChange={(e) => setRow(index, { ingredientId: e.target.value })}
                  >
                    <option value="">Elegir ingrediente...</option>
                    {available
                      .filter((i) => !taken.has(i.id) || i.id === row.ingredientId)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({INGREDIENT_KIND_LABEL[i.kind]} · {formatCurrency(i.unitCost)}/{i.unit})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="w-28">
                  <label htmlFor={`p-qty-${index}`} className="sr-only">Cantidad</label>
                  <input
                    id={`p-qty-${index}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.001"
                    placeholder={ingredient?.unit ?? "cant."}
                    className="input"
                    value={row.quantity}
                    onChange={(e) => setRow(index, { quantity: e.target.value })}
                  />
                </div>
                <p className="w-24 pb-2 text-right text-sm font-bold tabular-nums">{formatCurrency(lineCost)}</p>
                <button
                  type="button"
                  className="btn-icon border-2 border-fg/40 text-danger"
                  aria-label={`Quitar ${ingredient?.name ?? "ingrediente"}`}
                  onClick={() => setRows((rs) => rs.filter((_, i) => i !== index))}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>

        {rows.length > 0 && (
          <div>
            <label htmlFor="p-yield" className="label">Unidades que rinde esta cantidad</label>
            <input
              id="p-yield"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              className="input"
              value={yieldQty}
              onChange={(e) => setYieldQty(e.target.value)}
            />
            <p className="mt-1 text-xs text-fg/70">
              Deja 1 si las cantidades son para una unidad. Si cargas un lote (ej. 50 tequeños), indica 50.
            </p>
          </div>
        )}

        {baseOptions.length > 0 && (
          <div>
            <label htmlFor="p-base" className="label">Receta base (opcional)</label>
            <select id="p-base" className="input" value={baseRecipeId} onChange={(e) => setBaseRecipeId(e.target.value)}>
              <option value="">Sin base</option>
              {baseOptions.map((r) => (
                <option key={r.id} value={r.id}>{r.name} (rinde {r.yieldQty})</option>
              ))}
            </select>
          </div>
        )}

        {hasRecipe && (
          <p className="text-xs font-semibold text-fg/80">
            Con receta, cada venta descuenta los ingredientes en lugar del stock del producto.
          </p>
        )}
      </section>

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
        <p className="rounded-lg bg-fg/10 px-3 py-2 text-xs font-semibold text-fg/80">
          Sin ingredientes cargados: el precio es manual.
        </p>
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
