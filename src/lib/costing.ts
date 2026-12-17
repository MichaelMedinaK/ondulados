import { STOCKED_INGREDIENT_KINDS, type IngredientKind } from "./constants";

// Motor de costeo puro: sin Prisma ni React, para que el servidor y la vista
// previa de los formularios calculen exactamente lo mismo.

export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export interface IngredientCost {
  id: string;
  name: string;
  unit: string;
  kind: IngredientKind;
  packSize: number;
  packPrice: number;
}

/** Renglón de receta: un insumo o una sub-receta (exactamente uno de los dos). */
export interface RecipeItemInput {
  ingredientId?: string | null;
  subRecipeId?: string | null;
  quantity: number;
}

export interface RecipeNode {
  id: string;
  name: string;
  yieldQty: number;
  items: RecipeItemInput[];
}

export type CostLineKind = IngredientKind | "RECETA";

export interface RecipeCostLine {
  ingredientId: string | null;
  subRecipeId: string | null;
  name: string;
  unit: string;
  kind: CostLineKind;
  quantity: number;
  unitCost: number;
  lineCost: number;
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

export class RecipeCycleError extends Error {
  constructor(name: string) {
    super(`La receta "${name}" termina usándose a sí misma.`);
  }
}

/** Costo por unidad de consumo derivado del lote de compra: $700 / 1000 g = $0,70 por g. */
export function unitCostOf(ingredient: Pick<IngredientCost, "packSize" | "packPrice">) {
  return ingredient.packSize > 0 ? ingredient.packPrice / ingredient.packSize : 0;
}

export const isStocked = (kind: IngredientKind) => STOCKED_INGREDIENT_KINDS.includes(kind);

/**
 * Calcula costos de recetas que pueden usar otras recetas como ingrediente
 * (masa x50 → tequeño de queso → tequeño frito → caja x12). Internamente se
 * trabaja sin redondear para no acumular errores entre niveles.
 */
export class RecipeCoster {
  private memo = new Map<string, number>();

  constructor(
    private ingredients: Map<string, IngredientCost>,
    private recipes: Map<string, RecipeNode>,
  ) {}

  /** Costo sin redondear de una unidad de la receta guardada. */
  unitCostOf(recipeId: string, path: string[] = []): number {
    const cached = this.memo.get(recipeId);
    if (cached !== undefined) return cached;
    const recipe = this.recipes.get(recipeId);
    if (!recipe) return 0;
    if (path.includes(recipeId)) throw new RecipeCycleError(recipe.name);

    const { raw } = this.evaluate(recipe, [...path, recipeId]);
    this.memo.set(recipeId, raw);
    return raw;
  }

  /**
   * Costea una receta (guardada o en edición). `selfId` es la receta que se está
   * editando, para detectar si alguna sub-receta la vuelve a usar.
   */
  cost(recipe: Pick<RecipeNode, "yieldQty" | "items">, selfId?: string): RecipeCost {
    const { lines, raw, yieldQty, rawBatch } = this.evaluate(recipe, selfId ? [selfId] : []);
    return { lines, yieldQty, batchCost: round2(rawBatch), unitCost: round2(raw) };
  }

  private evaluate(recipe: Pick<RecipeNode, "yieldQty" | "items">, path: string[]) {
    const yieldQty = recipe.yieldQty > 0 ? recipe.yieldQty : 1;
    const lines: RecipeCostLine[] = [];
    let rawBatch = 0;

    for (const item of recipe.items) {
      let line: Omit<RecipeCostLine, "lineCost"> | null = null;
      if (item.subRecipeId) {
        const sub = this.recipes.get(item.subRecipeId);
        if (sub) {
          line = {
            ingredientId: null,
            subRecipeId: sub.id,
            name: sub.name,
            unit: "u",
            kind: "RECETA",
            quantity: item.quantity,
            unitCost: this.unitCostOf(sub.id, path),
          };
        }
      } else if (item.ingredientId) {
        const ingredient = this.ingredients.get(item.ingredientId);
        if (ingredient) {
          line = {
            ingredientId: ingredient.id,
            subRecipeId: null,
            name: ingredient.name,
            unit: ingredient.unit,
            kind: ingredient.kind,
            quantity: item.quantity,
            unitCost: unitCostOf(ingredient),
          };
        }
      }
      if (!line) continue;
      const rawLine = line.quantity * line.unitCost;
      rawBatch += rawLine;
      lines.push({ ...line, lineCost: round2(rawLine) });
    }

    return { lines, rawBatch, yieldQty, raw: rawBatch / yieldQty };
  }
}

export interface ProductCostInput {
  id: string;
  recipeId: string | null;
  manualCost: number | null;
  components: { productId: string; quantity: number }[];
}

/**
 * Costo de producir una unidad de venta: costo cargado a mano, receta o suma
 * de componentes (promos). null cuando no hay forma de calcularlo.
 */
export function computeProductCosts(products: ProductCostInput[], coster: RecipeCoster) {
  const costs = new Map<string, number | null>();
  for (const p of products) {
    if (p.components.length > 0) continue;
    // El costo real cargado a mano manda sobre la receta.
    costs.set(p.id, p.manualCost ?? (p.recipeId ? coster.unitCostOf(p.recipeId) : null));
  }
  for (const p of products) {
    if (p.components.length === 0) continue;
    const parts = p.components.map((c) => {
      const cost = costs.get(c.productId);
      return cost === null || cost === undefined ? null : cost * c.quantity;
    });
    costs.set(p.id, parts.includes(null) ? null : parts.reduce<number>((sum, v) => sum + v!, 0));
  }
  return new Map([...costs].map(([id, cost]) => [id, cost === null ? null : round2(cost)]));
}

/**
 * Precio ideal: costo + merma + % de ganancia (el del producto o el global),
 * redondeado al múltiplo configurado.
 */
export function suggestPrice(unitCost: number, rules: PricingRules, targetMarginPercent?: number | null) {
  const markup = targetMarginPercent ?? rules.markupPercent;
  const withWaste = unitCost * (1 + rules.wastePercent / 100);
  const raw = withWaste * (1 + markup / 100);
  if (rules.roundTo < 1) return round2(raw);

  const rounded = Math.round(raw / rules.roundTo) * rules.roundTo;
  // Un costo menor a medio múltiplo redondearía a 0: nunca se regala el producto.
  return rounded === 0 && raw > 0 ? rules.roundTo : rounded;
}

export interface ProductMetrics {
  /** Sobrante: precio de venta − costo de producción. */
  profit: number;
  /** % de ganancia sobre el costo, como en la planilla: sobrante / costo. */
  profitPercent: number;
  /** Precio de venta − precio ideal; negativo indica que se vende por debajo del ideal. */
  priceGap: number;
  /** Precio de venta / unidades de la presentación. */
  unitValue: number;
}

export function productMetrics(price: number, cost: number, idealPrice: number, packUnits = 1): ProductMetrics {
  const profit = round2(price - cost);
  return {
    profit,
    profitPercent: cost > 0 ? round2((profit / cost) * 100) : 0,
    priceGap: round2(price - idealPrice),
    unitValue: round2(price / (packUnits > 0 ? packUnits : 1)),
  };
}