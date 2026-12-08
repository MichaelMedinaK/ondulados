import { authFields, firstError } from "@/lib/validations";

export const newPasswordValidators = {
  password: (value: string) => value ? firstError(authFields.password, value) : "Crea una contraseña.",
  confirmPassword: (value: string, values: { password: string }) => {
    if (!value) return "Repite tu contraseña.";
    return value === values.password ? undefined : "Las contraseñas no coinciden.";
  },
};
