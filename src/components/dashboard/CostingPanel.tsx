"use client";

import { ChefHat, Pencil, Plus, Search, Settings2, Sprout, Trash2, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteIngredient, deleteRecipe } from "@/actions/costing";
import { cn } from "@/lib/cn";
import { INGREDIENT_KIND_LABEL } from "@/lib/constants";
import { isStocked, type PricingRules } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import type { IngredientDTO, PricingRulesDTO, ProductDTO, RecipeDTO } from "@/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { IngredientAdjustSheet } from "./IngredientAdjustSheet";
import { IngredientFormSheet } from "./IngredientFormSheet";
import { PricingRulesForm } from "./PricingRulesForm";
import { RecipeFormSheet } from "./RecipeFormSheet";

type Section = "ingredients" | "recipes" | "rules";

const SECTIONS: { id: Section; label: string; icon: typeof Sprout }[] = [
  { id: "ingredients", label: "Insumos", icon: Sprout },
  { id: "recipes", label: "Recetas", icon: ChefHat },
  { id: "rules", label: "Pautas de precio", icon: Settings2 },
];

export const ingredientIsLow = (i: IngredientDTO) =>
  i.isActive && isStocked(i.kind) && i.stock <= i.minStock;

interface Props {
  ingredients: IngredientDTO[];
  recipes: RecipeDTO[];
  products: ProductDTO[];
  rules: PricingRulesDTO;
  canWrite: boolean;
}

export function CostingPanel({ ingredients, recipes, products, rules, canWrite }: Props) {
  const [section, setSection] = useState<Section>("ingredients");

  return (
    <section className="space-y-4" aria-labelledby="costing-title">
      <h2 id="costing-title" className="text-2xl font-extrabold">Recetas y costos</h2>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Secciones de costeo">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={section === s.id}
            onClick={() => setSection(s.id)}
            className={cn("chip", section === s.id && "chip-active")}
          >
            <s.icon aria-hidden="true" className="h-4 w-4" />
            {s.label}
          </button>
        ))}
      </div>

      {section === "ingredients" && <IngredientsSection ingredients={ingredients} canWrite={canWrite} />}
      {section === "recipes" && (
        <RecipesSection
          recipes={recipes}
          ingredients={ingredients}
          products={products}
          rules={rules}
          canWrite={canWrite}
        />
      )}
      {section === "rules" && <PricingRulesForm rules={rules} canWrite={canWrite} />}
    </section>
  );
}

function IngredientsSection({
  ingredients,
  canWrite,
}: {
  ingredients: IngredientDTO[];
  canWrite: boolean;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<IngredientDTO | "new" | null>(null);
  const [adjusting, setAdjusting] = useState<IngredientDTO | null>(null);
  const [removing, setRemoving] = useState<IngredientDTO | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const q = query.trim().toLowerCase();
  const visible = ingredients.filter((i) => !q || i.name.toLowerCase().includes(q));

  const confirmRemove = () => {
    if (!removing) return;
    startTransition(async () => {
      const res = await deleteIngredient(removing.id);
      if (!res.ok) return toast.error(res.error);
      toast.success("Insumo eliminado.");
      setRemoving(null);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-fg/60" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar insumo"
            className="input pl-10"
            aria-label="Buscar insumos"
          />
        </div>
        {canWrite && (
          <button className="btn-primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo insumo
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title="Todavía no hay insumos"
          description="Cargá harina, queso, packaging o mano de obra con el precio del lote de compra."
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-3">
          {visible.map((i) => {
            const low = ingredientIsLow(i);
            return (
              <li
                key={i.id}
                className={cn(
                  "card space-y-3 border-l-8",
                  low ? "border-l-danger" : "border-l-transparent",
                  !i.isActive && "opacity-60",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold leading-tight">{i.name}</p>
                    <p className="text-xs font-semibold text-fg/70">
                      {INGREDIENT_KIND_LABEL[i.kind]} · lote de {i.packSize} {i.unit} a {formatCurrency(i.packPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 text-right">
                    <span className="block text-lg font-extrabold tabular-nums">{formatCurrency(i.unitCost)}</span>
                    <span className="text-xs font-semibold text-fg/70">por {i.unit}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                  {isStocked(i.kind) ? (
                    <span className="tabular-nums">
                      {i.stock} {i.unit}
                      <span className="text-xs font-medium text-fg/70"> (mín. {i.minStock})</span>
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-fg/70">No descuenta existencias</span>
                  )}
                  {low && (
                    <span className="badge bg-danger text-on-primary">
                      <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
                      Reponer
                    </span>
                  )}
                </div>

                {canWrite && (
                  <div className="flex flex-wrap gap-2">
                    {isStocked(i.kind) && (
                      <button className="btn-secondary flex-1" onClick={() => setAdjusting(i)}>
                        Cargar
                      </button>
                    )}
                    <button className="btn-secondary flex-1" onClick={() => setEditing(i)}>
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                      Editar
                    </button>
                    <button
                      className="btn-icon border-2 border-fg/40 text-danger"
                      aria-label={`Eliminar ${i.name}`}
                      disabled={i.recipeCount > 0}
                      title={i.recipeCount > 0 ? "Se usa en una receta" : undefined}
                      onClick={() => setRemoving(i)}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <IngredientFormSheet target={editing} onClose={() => setEditing(null)} />
      <IngredientAdjustSheet ingredient={adjusting} onClose={() => setAdjusting(null)} />
      <ConfirmDialog
        open={removing !== null}
        title="Eliminar insumo"
        description={`Se eliminará "${removing?.name}". Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        pending={pending}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

function RecipesSection({
  recipes,
  ingredients,
  products,
  rules,
  canWrite,
}: {
  recipes: RecipeDTO[];
  ingredients: IngredientDTO[];
  products: ProductDTO[];
  rules: PricingRules;
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState<RecipeDTO | "new" | null>(null);
  const [removing, setRemoving] = useState<RecipeDTO | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const confirmRemove = () => {
    if (!removing) return;
    startTransition(async () => {
      const res = await deleteRecipe(removing.id);
      if (!res.ok) return toast.error(res.error);
      toast.success("Receta eliminada.");
      setRemoving(null);
    });
  };

  return (
    <div className="space-y-4">
      {canWrite && (
        <div className="flex justify-end">
          <button
            className="btn-primary"
            disabled={ingredients.length === 0}
            title={ingredients.length === 0 ? "Cargá insumos primero" : undefined}
            onClick={() => setEditing("new")}
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nueva receta
          </button>
        </div>
      )}

      {recipes.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="Todavía no hay recetas"
          description="Cargá la receta de un lote (ej. tequeños x50) y el sistema calcula costo y precio por unidad."
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-3">
          {recipes.map((r) => {
            const product = products.find((p) => p.id === r.productId);
            const offPrice = product && Math.abs(product.price - r.suggestedPrice) >= 0.01;
            return (
              <li key={r.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold leading-tight">{r.name}</p>
                    <p className="text-xs font-semibold text-fg/70">
                      Rinde {r.yieldQty} · {r.productName ?? "Receta base"}
                      {r.baseRecipeName && ` · hereda ${r.baseRecipeName}`}
                      {r.variantCount > 0 && ` · ${r.variantCount} variante${r.variantCount > 1 ? "s" : ""}`}
                    </p>
                  </div>
                  {product?.autoPrice && <span className="badge bg-amber text-brown">Precio automático</span>}
                </div>

                <dl className="space-y-1 text-sm font-semibold">
                  <div className="flex justify-between gap-2">
                    <dt className="text-fg/70">Costo del lote</dt>
                    <dd className="tabular-nums">{formatCurrency(r.batchCost)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-fg/70">Costo por unidad</dt>
                    <dd className="tabular-nums">{formatCurrency(r.unitCost)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 text-base font-extrabold">
                    <dt>Precio sugerido</dt>
                    <dd className="tabular-nums">{formatCurrency(r.suggestedPrice)}</dd>
                  </div>
                  {product && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-fg/70">Precio de venta actual</dt>
                      <dd className={cn("tabular-nums", offPrice && "text-danger")}>
                        {formatCurrency(product.price)}
                      </dd>
                    </div>
                  )}
                </dl>

                {canWrite && (
                  <div className="flex gap-2">
                    <button className="btn-secondary flex-1" onClick={() => setEditing(r)}>
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                      Editar receta
                    </button>
                    <button
                      className="btn-icon border-2 border-fg/40 text-danger"
                      aria-label={`Eliminar ${r.name}`}
                      disabled={r.variantCount > 0}
                      title={r.variantCount > 0 ? "Otras recetas la usan como base" : undefined}
                      onClick={() => setRemoving(r)}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <RecipeFormSheet
        target={editing}
        recipes={recipes}
        ingredients={ingredients}
        products={products}
        rules={rules}
        onClose={() => setEditing(null)}
      />
      <ConfirmDialog
        open={removing !== null}
        title="Eliminar receta"
        description={`Se eliminará la receta "${removing?.name}". El producto queda con su precio actual.`}
        confirmLabel="Eliminar"
        pending={pending}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
