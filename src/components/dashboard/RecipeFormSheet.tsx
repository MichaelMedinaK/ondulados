"use client";

import { useState, useTransition } from "react";
import { saveRecipe } from "@/actions/costing";
import { suggestPrice, type PricingRules } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, ProductDTO, RecipeDTO } from "@/types";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { itemsFromRows, RecipeItemsEditor, rowsFromItems, useRecipePreview } from "./RecipeItemsEditor";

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
  const [rows, setRows] = useState(() => rowsFromItems(recipe?.items));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  // Un producto solo admite una receta: se ofrecen los libres más el ya vinculado.
  const productOptions = products.filter((p) => !p.recipeId || p.id === recipe?.productId);

  const items = itemsFromRows(rows);
  const { cost, error: cycleError } = useRecipePreview(
    ingredients,
    recipes,
    { yieldQty: Number(yieldQty) || 1, items },
    recipe?.id,
  );
  const linkedProduct = products.find((p) => p.id === productId);
  const price = suggestPrice(cost.unitCost, rules, linkedProduct?.targetMarginPercent);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await saveRecipe({
        id: recipe?.id,
        name,
        yieldQty: Number(yieldQty),
        productId: productId || null,
        items,
      });
      if (!res.ok) return setError(res.error);
      toast.success(recipe ? "Receta actualizada." : "Receta creada.");
      onClose();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="r-name" className="label">Nombre de la receta</label>
        <input id="r-name" required autoFocus className="input" placeholder="Masa de tequeños x50" value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="r-yield" className="label">Rinde (unidades)</label>
          <input id="r-yield" type="number" inputMode="numeric" min={1} step={1} required className="input" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
        </div>
        <div>
          <label htmlFor="r-product" className="label">Producto de venta</label>
          <select id="r-product" className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Ninguno (receta intermedia)</option>
            {productOptions.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      <RecipeItemsEditor
        idPrefix="r"
        rows={rows}
        onChange={setRows}
        ingredients={ingredients}
        recipes={recipes}
        selfId={recipe?.id}
        cost={cost}
        title="Insumos y sub-recetas"
        emptyText="Agregá el primer insumo o sub-receta."
      />

      {cycleError && <p role="alert" className="alert-error">{cycleError}</p>}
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
          <dt>Precio sugerido</dt>
          <dd className="tabular-nums">{formatCurrency(price)}</dd>
        </div>
      </dl>

      {error && <p role="alert" className="alert-error">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={pending || !!cycleError}>
          {pending && <Spinner />}
          {pending ? "Guardando..." : "Guardar receta"}
        </button>
      </div>
    </form>
  );
}
