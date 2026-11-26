import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

interface QuantityStepperProps {
  value: number;
  label: string;
  onDecrement: () => void;
  onIncrement: () => void;
  disableDecrement?: boolean;
  disableIncrement?: boolean;
  pending?: boolean;
  // Si se informa, el valor es un botón (p. ej. para abrir el ajuste por lote).
  onValueClick?: () => void;
  className?: string;
}

export function QuantityStepper({
  value,
  label,
  onDecrement,
  onIncrement,
  disableDecrement,
  disableIncrement,
  pending,
  onValueClick,
  className,
}: QuantityStepperProps) {
  const valueClass = "flex h-11 min-w-12 items-center justify-center px-2 text-base font-extrabold tabular-nums";
  return (
    <div className={cn("inline-flex items-center gap-1", className)} role="group" aria-label={label}>
      <button
        type="button"
        className="btn-icon border-2 border-fg/40 hover:bg-fg/10"
        onClick={onDecrement}
        disabled={disableDecrement || pending}
        aria-label={`Restar ${label}`}
      >
        <Minus aria-hidden="true" className="h-5 w-5" />
      </button>
      {onValueClick ? (
        <button
          type="button"
          onClick={onValueClick}
          className={cn(valueClass, "rounded-lg underline decoration-dotted underline-offset-4 hover:bg-fg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
          aria-label={`${label}: ${value}. Ajustar cantidad`}
        >
          {pending ? <Spinner /> : value}
        </button>
      ) : (
        <span className={valueClass} aria-live="polite">
          {pending ? <Spinner /> : value}
        </span>
      )}
      <button
        type="button"
        className="btn-icon border-2 border-fg/40 hover:bg-fg/10"
        onClick={onIncrement}
        disabled={disableIncrement || pending}
        aria-label={`Sumar ${label}`}
      >
        <Plus aria-hidden="true" className="h-5 w-5" />
      </button>
    </div>
  );
}
