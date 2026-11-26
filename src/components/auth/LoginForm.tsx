"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/actions/auth";
import { authFields, firstError } from "@/lib/validations";
import { TextField, PasswordField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { useAuthForm } from "./useAuthForm";

const validators = {
  email: (v: string) => (v.trim() ? firstError(authFields.email, v) : "Ingresa tu correo electrónico."),
  password: (v: string) => (v ? undefined : "Ingresa tu contraseña."),
};

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  const { bind, onSubmit } = useAuthForm({ email: "", password: "" }, validators, state);

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      <h2 className="text-xl font-extrabold">Iniciar sesión</h2>

      <TextField
        label="Correo electrónico"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        {...bind("email")}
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

      <p className="text-center text-sm text-fg/80">
        ¿No tienes cuenta?{" "}
        <Link href="/register" className="font-semibold text-primary underline underline-offset-2">
          Regístrate
        </Link>
      </p>
    </form>
  );
}
