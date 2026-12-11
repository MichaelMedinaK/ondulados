"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { INGREDIENT_KIND_LABEL } from "@/lib/constants";
import {
  RecipeCoster,
  RecipeCycleError,
  type IngredientCost,
  type RecipeCost,
  type RecipeItemInput,
  type RecipeNode,
} from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, RecipeDTO } from "@/types";

/** Renglón en edición: `ref` es "i:<insumo>" o "r:<receta>". */
export interface ItemRow {
  ref: string;
  quantity: string;
}

export const rowsFromItems = (items: RecipeItemInput[] = []): ItemRow[] =>
  items.map((i) => ({
    ref: i.subRecipeId ? `r:${i.subRecipeId}` : `i:${i.ingredientId}`,
    quantity: String(i.quantity),
  }));

export function itemsFromRows(rows: ItemRow[]): RecipeItemInput[] {
  return rows
    .filter((r) => r.ref && Number(r.quantity) > 0)
    .map((r) => {
      const id = r.ref.slice(2);
      return r.ref.startsWith("r:")
        ? { ingredientId: null, subRecipeId: id, quantity: Number(r.quantity) }
        : { ingredientId: id, subRecipeId: null, quantity: Number(r.quantity) };
    });
}

/** Costo en vivo de la receta en edición, con el mismo motor que usa el servidor. */
export function useRecipePreview(
  ingredients: IngredientDTO[],
  recipes: RecipeDTO[],
  recipe: { yieldQty: number; items: RecipeItemInput[] },
  selfId?: string,
): { cost: RecipeCost; error?: string } {
  const coster = useMemo(() => {
    const ingredientMap = new Map<string, IngredientCost>(
      ingredients.map((i) => [
        i.id,
        { id: i.id, name: i.name, unit: i.unit, kind: i.kind, packSize: i.packSize, packPrice: i.packPrice },
      ]),
    );
    const recipeMap = new Map<string, RecipeNode>(
      recipes.map((r) => [r.id, { id: r.id, name: r.name, yieldQty: r.yieldQty, items: r.items }]),
    );
    return { ingredientMap, recipeMap };
  }, [ingredients, recipes]);

  try {
    return { cost: new RecipeCoster(coster.ingredientMap, coster.recipeMap).cost(recipe, selfId) };
  } catch (e) {
    if (!(e instanceof RecipeCycleError)) throw e;
    return {
      cost: { lines: [], batchCost: 0, yieldQty: recipe.yieldQty, unitCost: 0 },
      error: `${e.message} Quitá esa sub-receta.`,
    };
  }
}

interface Props {
  idPrefix: string;
  rows: ItemRow[];
  onChange: (rows: ItemRow[]) => void;
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  /** Receta en edición: no puede usarse a sí misma. */
  selfId?: string;
  cost: RecipeCost;
  title?: string;
  emptyText?: string;
}

export function RecipeItemsEditor({
  idPrefix,
  rows,
  onChange,
  ingredients,
  recipes,
  selfId,
  cost,
  title = "Insumos y sub-recetas",
  emptyText = "Agregá el primer insumo o sub-receta.",
}: Props) {
  const activeIngredients = useMemo(() => ingredients.filter((i) => i.isActive), [ingredients]);
  const subRecipes = useMemo(() => recipes.filter((r) => r.id !== selfId), [recipes, selfId]);

  const setRow = (index: number, patch: Partial<ItemRow>) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold">{title}</h3>
        <button type="button" className="btn-secondary shrink-0" onClick={() => onChange([...rows, { ref: "", quantity: "" }])}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          Agregar
        </button>
      </div>

      {rows.length === 0 && <p className="text-sm text-fg/70">{emptyText}</p>}

      <ul className="space-y-2">
        {rows.map((row, index) => {
          const taken = new Set(rows.filter((_, i) => i !== index).map((r) => r.ref));
          const id = row.ref.slice(2);
          const isRecipe = row.ref.startsWith("r:");
          const line = cost.lines.find((l) => (isRecipe ? l.subRecipeId === id : l.ingredientId === id));
          const unit = isRecipe ? "u" : ingredients.find((i) => i.id === id)?.unit;
          const label = isRecipe
            ? recipes.find((r) => r.id === id)?.name
            : ingredients.find((i) => i.id === id)?.name;
          return (
            <li key={index} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[8rem] flex-1">
                <label htmlFor={`${idPrefix}-item-${index}`} className="sr-only">Insumo o receta</label>
                <select
                  id={`${idPrefix}-item-${index}`}
                  className="input"
                  value={row.ref}
                  onChange={(e) => setRow(index, { ref: e.target.value })}
                >
                  <option value="">Elegir...</option>
                  {activeIngredients.length > 0 && (
                    <optgroup label="Insumos">
                      {activeIngredients
                        .filter((i) => !taken.has(`i:${i.id}`))
                        .map((i) => (
                          <option key={i.id} value={`i:${i.id}`}>
                            {i.name} ({INGREDIENT_KIND_LABEL[i.kind]} · {formatCurrency(i.unitCost)}/{i.unit})
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {subRecipes.length > 0 && (
                    <optgroup label="Recetas (por unidad que rinden)">
                      {subRecipes
                        .filter((r) => !taken.has(`r:${r.id}`))
                        .map((r) => (
                          <option key={r.id} value={`r:${r.id}`}>
                            {r.name} ({formatCurrency(r.unitCost)}/u)
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div className="w-28">
                <label htmlFor={`${idPrefix}-qty-${index}`} className="sr-only">Cantidad</label>
                <input
                  id={`${idPrefix}-qty-${index}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.001"
                  placeholder={unit ?? "cant."}
                  className="input"
                  value={row.quantity}
                  onChange={(e) => setRow(index, { quantity: e.target.value })}
                />
              </div>
              <p className="w-24 pb-2 text-right text-sm font-bold tabular-nums">{formatCurrency(line?.lineCost ?? 0)}</p>
              <button
                type="button"
                className="btn-icon border-2 border-fg/40 text-danger"
                aria-label={`Quitar ${label ?? "renglón"}`}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
