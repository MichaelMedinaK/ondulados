"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction } from "@/actions/auth";
import { authFields, firstError } from "@/lib/validations";
import { TextField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { useAuthForm } from "./useAuthForm";

const validators = {
  email: (v: string) => (v.trim() ? firstError(authFields.email, v) : "Ingresa tu correo electrónico."),
};

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, undefined);
  const { bind, onSubmit } = useAuthForm({ email: "" }, validators, state);

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      <h2 className="text-xl font-extrabold">Restablecer contraseña</h2>
      <p className="text-sm text-fg/80">
        Ingresa tu correo y te enviaremos un enlace para crear una nueva contraseña.
      </p>

      <TextField
        label="Correo electrónico"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        {...bind("email")}
      />

      <FormMessage state={state} />

      <SubmitButton pendingLabel="Enviando...">Enviar enlace</SubmitButton>

      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-primary underline underline-offset-2">
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
