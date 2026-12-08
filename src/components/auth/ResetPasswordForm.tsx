"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/actions/auth";
import { PasswordField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { newPasswordValidators } from "./password-form";
import { useAuthForm } from "./useAuthForm";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  const { bind, onSubmit } = useAuthForm({ password: "", confirmPassword: "" }, newPasswordValidators, state);

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <FormMessage state={state} />
        <Link href="/login" className="btn-primary w-full">
          Ir a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      <h2 className="text-xl font-extrabold">Nueva contraseña</h2>
      <input type="hidden" name="token" value={token} />

      <PasswordField
        label="Nueva contraseña"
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

      <SubmitButton pendingLabel="Guardando...">Guardar contraseña</SubmitButton>
    </form>
  );
}
