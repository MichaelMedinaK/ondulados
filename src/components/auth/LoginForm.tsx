"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/actions/auth";
import { TextField, PasswordField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { useAuthForm } from "./useAuthForm";

const validators = {
  username: (v: string) => (v.trim() ? undefined : "Ingresa tu usuario."),
  password: (v: string) => (v ? undefined : "Ingresa tu contraseña."),
};

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  const { bind, onSubmit } = useAuthForm({ username: "", password: "" }, validators, state);

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      <h2 className="text-xl font-extrabold">Iniciar sesión</h2>

      <TextField
        label="Usuario"
        autoComplete="username"
        autoCapitalize="none"
        required
        {...bind("username")}
      />

      <PasswordField
        label="Contraseña"
        autoComplete="current-password"
        required
        labelAside={
          <Link href="/forgot-password" className="text-sm font-semibold text-primary underline underline-offset-2">
            ¿Olvidaste tu contraseña?
          </Link>
        }
        {...bind("password")}
      />

      <FormMessage state={state} />

      <SubmitButton pendingLabel="Ingresando...">Ingresar</SubmitButton>
    </form>
  );
}
