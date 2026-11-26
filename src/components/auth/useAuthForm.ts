"use client";

import { useEffect, useState } from "react";
import type { FormState } from "@/actions/auth";

type Values<K extends string> = Record<K, string>;
type Validators<K extends string> = Record<
  K,
  (value: string, values: Values<NoInfer<K>>) => string | undefined
>;

// Validación en vivo: el error de un campo aparece al salir de él (o al enviar) y se actualiza al escribir.
export function useAuthForm<K extends string>(
  initial: Values<K>,
  validators: Validators<K>,
  serverState: FormState,
) {
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({});
  const [edited, setEdited] = useState<Partial<Record<K, boolean>>>({});

  // Cada respuesta nueva del servidor vuelve a mostrar sus errores de campo.
  useEffect(() => setEdited({}), [serverState]);

  const names = Object.keys(validators) as K[];
  const clientErrors = Object.fromEntries(
    names.map((name) => [name, validators[name](values[name], values)]),
  ) as Record<K, string | undefined>;

  const bind = (name: K) => ({
    name,
    value: values[name],
    error:
      (touched[name] ? clientErrors[name] : undefined) ??
      (edited[name] ? undefined : serverState?.fieldErrors?.[name]?.[0]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      setEdited((x) => ({ ...x, [name]: true }));
    },
    onBlur: () => setTouched((t) => ({ ...t, [name]: true })),
  });

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!names.some((name) => clientErrors[name])) return;
    e.preventDefault();
    setTouched(Object.fromEntries(names.map((name) => [name, true])) as Record<K, boolean>);
    const form = e.currentTarget;
    requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };

  return { bind, onSubmit };
}
