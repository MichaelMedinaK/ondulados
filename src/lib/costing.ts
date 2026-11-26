import { STOCKED_INGREDIENT_KINDS, type IngredientKind } from "./constants";

// Motor de costeo puro: sin Prisma ni React, para que el servidor y la vista
// previa del formulario calculen exactamente lo mismo.

export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export interface IngredientCost {
  id: string;
  name: string;
  unit: string;
  kind: IngredientKind;
  packSize: number;
  packPrice: number;
}

export interface RecipeItemInput {
  ingredientId: string;
  quantity: number;
}

export interface RecipeCostInput {
  yieldQty: number;
  items: RecipeItemInput[];
  base?: { yieldQty: number; items: RecipeItemInput[] } | null;
}

export interface RecipeCostLine {
  ingredientId: string;
  name: string;
  unit: string;
  kind: IngredientKind;
  quantity: number;
  unitCost: number;
  lineCost: number;
  fromBase: boolean;
}

export interface RecipeCost {
  lines: RecipeCostLine[];
  batchCost: number;
  yieldQty: number;
  unitCost: number;
}

export interface PricingRules {
  markupPercent: number;
  wastePercent: number;
  roundTo: number;
}

/** Costo por unidad de consumo derivado del lote de compra: $700 / 1000 g = $0,70 por g. */
export function unitCostOf(ingredient: Pick<IngredientCost, "packSize" | "packPrice">) {
  return ingredient.packSize > 0 ? ingredient.packPrice / ingredient.packSize : 0;
}

export const isStocked = (kind: IngredientKind) => STOCKED_INGREDIENT_KINDS.includes(kind);

/**
 * Costea un lote y lo divide por el rinde. Las cantidades heredadas de la receta
 * base se escalan cuando la variante rinde distinto que la base.
 */
export function computeRecipeCost(
  recipe: RecipeCostInput,
  ingredients: Map<string, IngredientCost>,
): RecipeCost {
  const yieldQty = recipe.yieldQty > 0 ? recipe.yieldQty : 1;
  const baseFactor =
    recipe.base && recipe.base.yieldQty > 0 ? yieldQty / recipe.base.yieldQty : 1;

  const toLine = (item: RecipeItemInput, fromBase: boolean): RecipeCostLine | null => {
    const ingredient = ingredients.get(item.ingredientId);
    if (!ingredient) return null;
    const quantity = fromBase ? item.quantity * baseFactor : item.quantity;
    const unitCost = unitCostOf(ingredient);
    return {
      ingredientId: ingredient.id,
      name: ingredient.name,
      unit: ingredient.unit,
      kind: ingredient.kind,
      quantity,
      unitCost,
      lineCost: round2(quantity * unitCost),
      fromBase,
    };
  };

  const lines = [
    ...(recipe.base?.items ?? []).map((i) => toLine(i, true)),
    ...recipe.items.map((i) => toLine(i, false)),
  ].filter((l): l is RecipeCostLine => l !== null);

  const batchCost = round2(lines.reduce((sum, l) => sum + l.lineCost, 0));
  return { lines, batchCost, yieldQty, unitCost: round2(batchCost / yieldQty) };
}

/** Cantidad de cada insumo que consume UNA unidad de venta; agrupa base y extras. */
export function consumptionPerUnit(cost: RecipeCost) {
  const totals = new Map<string, { quantity: number; name: string; unit: string }>();
  for (const line of cost.lines) {
    if (!isStocked(line.kind)) continue;
    const current = totals.get(line.ingredientId);
    const quantity = (current?.quantity ?? 0) + line.quantity / cost.yieldQty;
    totals.set(line.ingredientId, { quantity, name: line.name, unit: line.unit });
  }
  return totals;
}

/** Precio sugerido: costo + merma + markup, redondeado al múltiplo configurado. */
export function suggestPrice(unitCost: number, rules: PricingRules) {
  const withWaste = unitCost * (1 + rules.wastePercent / 100);
  const raw = withWaste * (1 + rules.markupPercent / 100);
  if (rules.roundTo < 1) return round2(raw);

  const rounded = Math.round(raw / rules.roundTo) * rules.roundTo;
  // Un costo menor a medio múltiplo redondearía a 0: nunca se regala el producto.
  return rounded === 0 && raw > 0 ? rules.roundTo : rounded;
}

/** Margen real sobre el precio de venta y ganancia por unidad. */
export function priceBreakdown(price: number, unitCost: number) {
  const profit = round2(price - unitCost);
  return {
    profit,
    marginPercent: price > 0 ? round2((profit / price) * 100) : 0,
    markupPercent: unitCost > 0 ? round2((profit / unitCost) * 100) : 0,
  };
}
