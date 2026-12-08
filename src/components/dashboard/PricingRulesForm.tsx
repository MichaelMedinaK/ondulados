"use client";

import { useState, useTransition } from "react";
import { savePricingSettings } from "@/actions/costing";
import { suggestPrice, type PricingRules } from "@/lib/costing";
import { formatCurrency } from "@/lib/format";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const EXAMPLE_COST = 500;

interface Props {
  rules: PricingRules;
  canWrite: boolean;
}

export function PricingRulesForm({ rules, canWrite }: Props) {
  const [markupPercent, setMarkup] = useState(String(rules.markupPercent));
  const [wastePercent, setWaste] = useState(String(rules.wastePercent));
  const [roundTo, setRoundTo] = useState(String(rules.roundTo));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const draft: PricingRules = {
    markupPercent: Number(markupPercent) || 0,
    wastePercent: Number(wastePercent) || 0,
    roundTo: Number(roundTo) || 0,
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setError(undefined);
    startTransition(async () => {
      const res = await savePricingSettings(draft);
      if (!res.ok) return setError(res.error);
      toast.success("Pautas actualizadas: se recalcularon los precios automáticos.");
    });
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <h3 className="text-lg font-extrabold">Pautas de precio</h3>
        <p className="text-sm text-fg/70">
          Se aplican a toda receta y recalculan los productos con precio automático.
        </p>
        {!canWrite && (
          <p className="text-sm text-fg/70">Solo un administrador puede cambiar estos valores.</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pr-markup" className="label">Margen sobre el costo (%)</label>
          <input id="pr-markup" type="number" inputMode="decimal" min={0} step="0.01" required disabled={!canWrite} className="input" value={markupPercent} onChange={(e) => setMarkup(e.target.value)} />
        </div>
        <div>
          <label htmlFor="pr-waste" className="label">Merma (%)</label>
          <input id="pr-waste" type="number" inputMode="decimal" min={0} max={100} step="0.01" required disabled={!canWrite} className="input" value={wastePercent} onChange={(e) => setWaste(e.target.value)} />
        </div>
        <div>
          <label htmlFor="pr-round" className="label">Redondear al múltiplo de</label>
          <input id="pr-round" type="number" inputMode="numeric" min={0} step={1} required disabled={!canWrite} className="input" value={roundTo} onChange={(e) => setRoundTo(e.target.value)} />
          <p className="mt-1 text-xs text-fg/70">0 = sin redondeo.</p>
        </div>
      </div>

      <p className="rounded-lg bg-fg/10 px-3 py-2 text-sm font-semibold">
        Ejemplo: un costo de {formatCurrency(EXAMPLE_COST)} se vende a{" "}
        <span className="tabular-nums">{formatCurrency(suggestPrice(EXAMPLE_COST, draft))}</span>
      </p>

      {error && <p role="alert" className="alert-error">{error}</p>}

      {canWrite && (
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending && <Spinner />}
            {pending ? "Guardando..." : "Guardar pautas"}
          </button>
        </div>
      )}
    </form>
  );
}
