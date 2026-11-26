"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/actions/auth";
import { authFields, firstError } from "@/lib/validations";
import { TextField, PasswordField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { useAuthForm } from "./useAuthForm";

const validators = {
  name: (v: string) => (v.trim() ? firstError(authFields.name, v) : "Ingresa tu nombre."),
  email: (v: string) => (v.trim() ? firstError(authFields.email, v) : "Ingresa tu correo electrónico."),
  password: (v: string) => (v ? firstError(authFields.password, v) : "Crea una contraseña."),
  confirmPassword: (v: string, values: { password: string }) => {
    if (!v) return "Repite tu contraseña.";
    return v === values.password ? undefined : "Las contraseñas no coinciden.";
  },
};

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, undefined);
  const { bind, onSubmit } = useAuthForm(
    { name: "", email: "", password: "", confirmPassword: "" },
    validators,
    state,
  );

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      <h2 className="text-xl font-extrabold">Crear cuenta</h2>

      <TextField label="Nombre" autoComplete="name" required {...bind("name")} />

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
        autoComplete="new-password"
        required
        hint="Mínimo 8 caracteres, con letras y números."
        {...bind("password")}
      />

      <PasswordField
        label="Confirmar contraseña"
        autoComplete="new-password"
        required
        {...bind("confirmPassword")}
      />

      <FormMessage state={state} />

      <SubmitButton pendingLabel="Creando cuenta...">Crear cuenta</SubmitButton>

      <p className="text-center text-sm text-fg/80">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-semibold text-primary underline underline-offset-2">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
