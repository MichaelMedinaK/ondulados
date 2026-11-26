"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { saveRecipe } from "@/actions/costing";
import { INGREDIENT_KIND_LABEL } from "@/lib/constants";
import { computeRecipeCost, suggestPrice, type IngredientCost, type PricingRules } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, ProductDTO, RecipeDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface Row {
  ingredientId: string;
  quantity: string;
}

interface Props {
  target: RecipeDTO | "new" | null;
  recipes: RecipeDTO[];
  ingredients: IngredientDTO[];
  products: ProductDTO[];
  rules: PricingRules;
  onClose: () => void;
}

export function RecipeFormSheet({ target, recipes, ingredients, products, rules, onClose }: Props) {
  const recipe = target === "new" || target === null ? null : target;
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={recipe ? "Editar receta" : "Nueva receta"}
      description={recipe?.name ?? "Cargá el lote completo y el rinde; el costo por unidad se calcula solo."}
    >
      {target !== null && (
        <RecipeForm
          key={recipe?.id ?? "new"}
          recipe={recipe}
          recipes={recipes}
          ingredients={ingredients}
          products={products}
          rules={rules}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

function RecipeForm({
  recipe,
  recipes,
  ingredients,
  products,
  rules,
  onClose,
}: {
  recipe: RecipeDTO | null;
  recipes: RecipeDTO[];
  ingredients: IngredientDTO[];
  products: ProductDTO[];
  rules: PricingRules;
  onClose: () => void;
}) {
  const [name, setName] = useState(recipe?.name ?? "");
  const [yieldQty, setYieldQty] = useState(String(recipe?.yieldQty ?? 1));
  const [productId, setProductId] = useState(recipe?.productId ?? "");
  const [baseRecipeId, setBaseRecipeId] = useState(recipe?.baseRecipeId ?? "");
  const [rows, setRows] = useState<Row[]>(
    recipe?.items.map((i) => ({ ingredientId: i.ingredientId, quantity: String(i.quantity) })) ?? [],
  );
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const available = useMemo(() => ingredients.filter((i) => i.isActive), [ingredients]);

  // Solo las plantillas (sin producto) pueden servir de base, y nunca la receta actual.
  const baseOptions = recipes.filter((r) => !r.productId && r.id !== recipe?.id);

  // Un producto solo admite una receta: se ofrecen los libres más el ya vinculado.
  const productOptions = products.filter((p) => !p.recipeId || p.id === recipe?.productId);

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

  const base = baseOptions.find((r) => r.id === baseRecipeId);
  const cost = computeRecipeCost(
    {
      yieldQty: Number(yieldQty) || 1,
      items: rows
        .filter((r) => r.ingredientId && Number(r.quantity) > 0)
        .map((r) => ({ ingredientId: r.ingredientId, quantity: Number(r.quantity) })),
      base: base && { yieldQty: base.yieldQty, items: base.items },
    },
    costMap,
  );
  const price = suggestPrice(cost.unitCost, rules);

  const setRow = (index: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveRecipe({
        id: recipe?.id,
        name,
        yieldQty: Number(yieldQty),
        baseRecipeId: baseRecipeId || null,
        productId: productId || null,
        items: rows
          .filter((r) => r.ingredientId && Number(r.quantity) > 0)
          .map((r) => ({ ingredientId: r.ingredientId, quantity: Number(r.quantity) })),
      });
      if (!res.ok) return setError(res.error);
      toast.success(recipe ? "Receta actualizada." : "Receta creada.");
      onClose();
    });
  };

  const inherited = cost.lines.filter((l) => l.fromBase);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="r-name" className="label">Nombre de la receta</label>
        <input id="r-name" required autoFocus className="input" placeholder="Tequeños base x50" value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="r-yield" className="label">Rinde (unidades)</label>
          <input id="r-yield" type="number" inputMode="numeric" min={1} step={1} required className="input" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
        </div>
        <div>
          <label htmlFor="r-product" className="label">Producto de venta</label>
          <select id="r-product" className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Ninguno (receta base)</option>
            {productOptions.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {productId ? (
        <div>
          <label htmlFor="r-base" className="label">Receta base (opcional)</label>
          <select id="r-base" className="input" value={baseRecipeId} onChange={(e) => setBaseRecipeId(e.target.value)}>
            <option value="">Sin base: cargo todos los insumos acá</option>
            {baseOptions.map((r) => (
              <option key={r.id} value={r.id}>{r.name} (rinde {r.yieldQty})</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-fg/70">
            Heredás los insumos de la base y acá sumás solo los extras de esta variante.
          </p>
        </div>
      ) : (
        <p className="rounded-lg bg-fg/10 px-3 py-2 text-xs font-semibold text-fg/80">
          Sin producto vinculado es una receta base reutilizable por otras variantes.
        </p>
      )}

      {inherited.length > 0 && (
        <section className="space-y-1.5 rounded-lg border-2 border-dashed border-fg/25 p-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-fg/70">
            Heredado de {base?.name}
          </h3>
          <ul className="space-y-1 text-sm">
            {inherited.map((l) => (
              <li key={l.ingredientId} className="flex justify-between gap-2">
                <span className="truncate">{l.name} · {+l.quantity.toFixed(3)} {l.unit}</span>
                <span className="shrink-0 tabular-nums">{formatCurrency(l.lineCost)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold">Insumos de esta receta</h3>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setRows((rs) => [...rs, { ingredientId: "", quantity: "" }])}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Agregar
          </button>
        </div>

        {rows.length === 0 && (
          <p className="text-sm text-fg/70">
            {base ? "Sin extras: esta variante cuesta lo mismo que la base." : "Agregá el primer insumo."}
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
                  <label htmlFor={`r-ing-${index}`} className="sr-only">Insumo</label>
                  <select
                    id={`r-ing-${index}`}
                    className="input"
                    value={row.ingredientId}
                    onChange={(e) => setRow(index, { ingredientId: e.target.value })}
                  >
                    <option value="">Elegir insumo...</option>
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
                  <label htmlFor={`r-qty-${index}`} className="sr-only">Cantidad</label>
                  <input
                    id={`r-qty-${index}`}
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
                <p className="w-24 pb-2 text-right text-sm font-bold tabular-nums">
                  {formatCurrency(lineCost)}
                </p>
                <button
                  type="button"
                  className="btn-icon border-2 border-fg/40 text-danger"
                  aria-label={`Quitar ${ingredient?.name ?? "insumo"}`}
                  onClick={() => setRows((rs) => rs.filter((_, i) => i !== index))}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <dl className="space-y-1.5 rounded-lg bg-fg/10 p-3 text-sm font-semibold">
        <div className="flex justify-between gap-2">
          <dt>Costo del lote</dt>
          <dd className="tabular-nums">{formatCurrency(cost.batchCost)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Costo por unidad (÷ {cost.yieldQty})</dt>
          <dd className="tabular-nums">{formatCurrency(cost.unitCost)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-t-2 border-fg/15 pt-1.5 text-base font-extrabold">
          <dt>Precio sugerido (+{rules.markupPercent}%)</dt>
          <dd className="tabular-nums">{formatCurrency(price)}</dd>
        </div>
      </dl>

      {error && <p role="alert" className="alert-error">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending && <Spinner />}
          {pending ? "Guardando..." : "Guardar receta"}
        </button>
      </div>
    </form>
  );
}
