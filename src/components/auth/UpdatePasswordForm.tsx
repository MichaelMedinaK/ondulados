"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/actions/auth";
import { resetUserPasswordAction } from "@/actions/users";
import { PasswordField } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FormMessage } from "./form-feedback";
import { newPasswordValidators } from "./password-form";
import { useAuthForm } from "./useAuthForm";

export function UpdatePasswordForm({ userId }: { userId?: string }) {
  const [state, action] = useActionState(
    userId ? resetUserPasswordAction.bind(null, userId) : changePasswordAction,
    undefined,
  );
  const { bind, onSubmit } = useAuthForm(
    { currentPassword: "", password: "", confirmPassword: "" },
    {
      currentPassword: (value) => (!userId && !value ? "Ingresa tu contraseña actual." : undefined),
      ...newPasswordValidators,
    },
    state,
  );

  if (state?.ok) return <FormMessage state={state} />;

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4" noValidate>
      {!userId && (
        <PasswordField
          label="Contraseña actual"
          autoComplete="current-password"
          required
          {...bind("currentPassword")}
        />
      )}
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
