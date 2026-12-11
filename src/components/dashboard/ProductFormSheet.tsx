"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { saveProduct } from "@/actions/stock";
import { productMetrics, suggestPrice, type PricingRules } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, ProductDTO, RecipeDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { itemsFromRows, RecipeItemsEditor, rowsFromItems, useRecipePreview } from "./RecipeItemsEditor";

interface FormValues {
  name: string;
  sku: string;
  category: string;
  unit: string;
  price: string;
  isActive: boolean;
  autoPrice: boolean;
  packUnits: string;
  targetMarginPercent: string;
  manualCost: string;
  priceWholesale: string;
  priceFrozenStores: string;
  priceMercadoPago: string;
}

const EMPTY: FormValues = {
  name: "",
  sku: "",
  category: "",
  unit: "u",
  price: "",
  isActive: true,
  autoPrice: false,
  packUnits: "1",
  targetMarginPercent: "",
  manualCost: "",
  priceWholesale: "",
  priceFrozenStores: "",
  priceMercadoPago: "",
};

const text = (n: number | null) => (n === null ? "" : String(n));

const toForm = (p: ProductDTO): FormValues => ({
  name: p.name,
  sku: p.sku ?? "",
  category: p.category ?? "",
  unit: p.unit,
  price: String(p.price),
  isActive: p.isActive,
  autoPrice: p.autoPrice,
  packUnits: String(p.packUnits),
  targetMarginPercent: text(p.targetMarginPercent),
  manualCost: text(p.manualCost),
  priceWholesale: text(p.priceWholesale),
  priceFrozenStores: text(p.priceFrozenStores),
  priceMercadoPago: text(p.priceMercadoPago),
});

// Los campos opcionales vacíos se guardan como null; "" llegaría como 0.
const optionalNumber = (value: string) => (value.trim() === "" ? null : Number(value));

type CostMode = "manual" | "recipe" | "combo";

const MODE_LABEL: Record<CostMode, string> = {
  manual: "Costo manual (ej. reventa)",
  recipe: "Receta con insumos",
  combo: "Promo armada con otros productos",
};

interface ComboRow {
  productId: string;
  quantity: string;
}

interface Props {
  // "new" crea; un producto edita; null mantiene el formulario cerrado.
  target: ProductDTO | "new" | null;
  categories: string[];
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  products: ProductDTO[];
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
  products,
  rules,
  onClose,
}: Omit<Props, "target"> & { product: ProductDTO | null }) {
  const current = product ? recipes.find((r) => r.productId === product.id) : undefined;

  const [values, setValues] = useState<FormValues>(product ? toForm(product) : EMPTY);
  const [mode, setMode] = useState<CostMode>(
    product && product.components.length > 0 ? "combo" : current ? "recipe" : "manual",
  );
  const [yieldQty, setYieldQty] = useState(String(current?.yieldQty ?? 1));
  const [rows, setRows] = useState(() => rowsFromItems(current?.items));
  const [comboRows, setComboRows] = useState<ComboRow[]>(
    () => product?.components.map((c) => ({ productId: c.productId, quantity: String(c.quantity) })) ?? [],
  );
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const setComboRow = (index: number, patch: Partial<ComboRow>) =>
    setComboRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const items = itemsFromRows(rows);
  const components = comboRows
    .filter((r) => r.productId && Number(r.quantity) > 0)
    .map((r) => ({ productId: r.productId, quantity: Number(r.quantity) }));
  const { cost, error: cycleError } = useRecipePreview(
    ingredients,
    recipes,
    { yieldQty: Number(yieldQty) || 1, items },
    current?.id,
  );

  // Las promos solo pueden armarse con productos comunes.
  const comboOptions = products.filter((p) => p.id !== product?.id && p.components.length === 0);

  let unitCost: number | null = null;
  if (mode === "recipe" && items.length > 0) {
    unitCost = cost.unitCost;
  } else if (mode === "combo" && components.length > 0) {
    const costs = components.map((c) => {
      const part = products.find((p) => p.id === c.productId)?.unitCost;
      return part === null || part === undefined ? null : part * c.quantity;
    });
    unitCost = costs.includes(null) ? null : costs.reduce<number>((sum, v) => sum + v!, 0);
  } else if (mode === "manual") {
    unitCost = optionalNumber(values.manualCost);
  }

  const targetMargin = optionalNumber(values.targetMarginPercent);
  const packUnits = Number(values.packUnits) || 1;
  const suggested = unitCost !== null ? suggestPrice(unitCost, rules, targetMargin) : null;
  const effectivePrice = values.autoPrice && suggested !== null ? suggested : Number(values.price) || 0;
  const metrics =
    unitCost !== null && suggested !== null ? productMetrics(effectivePrice, unitCost, suggested, packUnits) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveProduct({
        id: product?.id,
        name: values.name,
        sku: values.sku,
        category: values.category,
        unit: values.unit,
        price: effectivePrice,
        isActive: values.isActive,
        autoPrice: values.autoPrice,
        packUnits: Number(values.packUnits),
        targetMarginPercent: targetMargin,
        manualCost: mode === "manual" ? optionalNumber(values.manualCost) : null,
        priceWholesale: optionalNumber(values.priceWholesale),
        priceFrozenStores: optionalNumber(values.priceFrozenStores),
        priceMercadoPago: optionalNumber(values.priceMercadoPago),
        recipe: mode === "recipe" && items.length > 0 ? { yieldQty: Number(yieldQty), items } : null,
        components: mode === "combo" ? components : [],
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
            disabled={values.autoPrice && suggested !== null}
            className="input"
            value={values.autoPrice && suggested !== null ? suggested : values.price}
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
        <div>
          <label htmlFor="p-mode" className="label">¿Cómo se calcula el costo?</label>
          <select id="p-mode" className="input" value={mode} onChange={(e) => setMode(e.target.value as CostMode)}>
            {(Object.keys(MODE_LABEL) as CostMode[]).map((m) => (
              <option key={m} value={m}>{MODE_LABEL[m]}</option>
            ))}
          </select>
        </div>

        {mode === "manual" && (
          <div>
            <label htmlFor="p-manual-cost" className="label">Costo por unidad (opcional)</label>
            <input
              id="p-manual-cost"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              className="input"
              value={values.manualCost}
              onChange={(e) => set("manualCost", e.target.value)}
            />
          </div>
        )}

        {mode === "recipe" && (
          <>
            <RecipeItemsEditor
              idPrefix="p"
              rows={rows}
              onChange={setRows}
              ingredients={ingredients}
              recipes={recipes}
              selfId={current?.id}
              cost={cost}
              title="Insumos y sub-recetas"
              emptyText="Agregá insumos o recetas intermedias. El costo usa el precio de tus materias primas."
            />
            {cycleError && <p role="alert" className="alert-error">{cycleError}</p>}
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
            {items.length > 0 && (
              <p className="text-xs font-semibold text-fg/80">
                Con receta, cada venta descuenta los insumos en lugar del stock del producto.
              </p>
            )}
          </>
        )}

        {mode === "combo" && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Productos de la promo</h3>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => setComboRows((rs) => [...rs, { productId: "", quantity: "1" }])}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Agregar
              </button>
            </div>
            {comboRows.length === 0 && (
              <p className="text-sm text-fg/70">Cada venta descuenta el stock de los productos que agregues.</p>
            )}
            <ul className="space-y-2">
              {comboRows.map((row, index) => {
                const taken = new Set(comboRows.filter((_, i) => i !== index).map((r) => r.productId));
                return (
                  <li key={index} className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[8rem] flex-1">
                      <label htmlFor={`p-comp-${index}`} className="sr-only">Producto</label>
                      <select
                        id={`p-comp-${index}`}
                        className="input"
                        value={row.productId}
                        onChange={(e) => setComboRow(index, { productId: e.target.value })}
                      >
                        <option value="">Elegir producto...</option>
                        {comboOptions
                          .filter((p) => !taken.has(p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                      </select>
                    </div>
                    <div className="w-24">
                      <label htmlFor={`p-comp-qty-${index}`} className="sr-only">Cantidad</label>
                      <input
                        id={`p-comp-qty-${index}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        className="input"
                        value={row.quantity}
                        onChange={(e) => setComboRow(index, { quantity: e.target.value })}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-icon border-2 border-fg/40 text-danger"
                      aria-label="Quitar producto de la promo"
                      onClick={() => setComboRows((rs) => rs.filter((_, i) => i !== index))}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </section>

      <section className="space-y-3 rounded-lg border-2 border-fg/15 p-3">
        <h3 className="text-sm font-extrabold">Precios y presentación</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="p-pack" className="label">Unidades por presentación</label>
            <input
              id="p-pack"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              className="input"
              value={values.packUnits}
              onChange={(e) => set("packUnits", e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="p-margin" className="label">% de ganancia (opcional)</label>
            <input
              id="p-margin"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder={`${rules.markupPercent} (global)`}
              className="input"
              value={values.targetMarginPercent}
              onChange={(e) => set("targetMarginPercent", e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="p-wholesale" className="label">Mayorista</label>
            <input id="p-wholesale" type="number" inputMode="decimal" min={0} step="0.01" className="input" value={values.priceWholesale} onChange={(e) => set("priceWholesale", e.target.value)} />
          </div>
          <div>
            <label htmlFor="p-frozen" className="label">Tiendas de congelados</label>
            <input id="p-frozen" type="number" inputMode="decimal" min={0} step="0.01" className="input" value={values.priceFrozenStores} onChange={(e) => set("priceFrozenStores", e.target.value)} />
          </div>
          <div>
            <label htmlFor="p-mp" className="label">Mercado Pago</label>
            <input id="p-mp" type="number" inputMode="decimal" min={0} step="0.01" className="input" value={values.priceMercadoPago} onChange={(e) => set("priceMercadoPago", e.target.value)} />
          </div>
        </div>
      </section>

      {unitCost !== null && suggested !== null && metrics ? (
        <section className="space-y-2 rounded-lg bg-fg/10 p-3">
          <dl className="space-y-1 text-sm font-semibold">
            <div className="flex justify-between gap-2">
              <dt className="text-fg/70">Costo por unidad</dt>
              <dd className="tabular-nums">{formatCurrency(unitCost)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-fg/70">Precio sugerido</dt>
              <dd className="tabular-nums">{formatCurrency(suggested)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-fg/70">Ganancia por unidad</dt>
              <dd className="tabular-nums">
                {formatCurrency(metrics.profit)} ({metrics.profitPercent}% sobre el costo)
              </dd>
            </div>
            {packUnits > 1 && (
              <div className="flex justify-between gap-2">
                <dt className="text-fg/70">Valor por unidad de la presentación</dt>
                <dd className="tabular-nums">{formatCurrency(metrics.unitValue)}</dd>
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
            Calcular el precio solo desde el costo
          </label>
        </section>
      ) : (
        <p className="rounded-lg bg-fg/10 px-3 py-2 text-xs font-semibold text-fg/80">
          Sin costo calculable: el precio es manual.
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
