import { CircleAlert, CircleCheck } from "lucide-react";
import type { FormState } from "@/actions/auth";

export function FormMessage({ state }: { state: FormState }) {
  if (!state?.message) return null;
  const Icon = state.ok ? CircleCheck : CircleAlert;
  return (
    <p role={state.ok ? "status" : "alert"} className={state.ok ? "alert-success" : "alert-error"}>
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      {state.message}
    </p>
  );
}
