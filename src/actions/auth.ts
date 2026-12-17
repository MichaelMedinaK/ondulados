"use server";

import { AuthError } from "next-auth";
import { LOGIN_ERROR_CODES, signIn, signOut } from "@/auth";
import { getCurrentAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { updatePassword, verifyPassword } from "@/lib/passwords";
import { generateResetToken, hashToken, RESET_TOKEN_TTL_MS } from "@/lib/tokens";
import { sendPasswordResetEmail } from "@/lib/mail";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema } from "@/lib/validations";

export type FormState =
  | {
      ok?: boolean;
      message?: string;
      fieldErrors?: Partial<Record<string, string[]>>;
    }
  | undefined;

function loginFailure(error: AuthError): FormState {
  if (error.type !== "CredentialsSignin") {
    return { message: "No se pudo iniciar sesión. Intenta nuevamente." };
  }
  switch ((error as AuthError & { code?: string }).code) {
    case LOGIN_ERROR_CODES.userNotFound:
      return { fieldErrors: { username: ["Este usuario no existe."] } };
    case LOGIN_ERROR_CODES.wrongPassword:
      return { fieldErrors: { password: ["La contraseña es incorrecta."] } };
    case LOGIN_ERROR_CODES.userInactive:
      return { message: "Tu usuario está desactivado. Contacta a un administrador." };
    default:
      return { message: "Usuario o contraseña incorrectos." };
  }
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Ingresa tu usuario y contraseña." };

  try {
    await signIn("credentials", { ...parsed.data, redirectTo: "/gestion" });
  } catch (error) {
    if (error instanceof AuthError) return loginFailure(error);
    throw error; // NEXT_REDIRECT
  }
}

export async function requestPasswordResetAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (user?.isActive) {
    const { token, tokenHash } = generateResetToken();
    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      prisma.passwordResetToken.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      }),
    ]);
    const baseUrl = process.env.APP_URL ?? "http://localhost:3000";
    await sendPasswordResetEmail(user.email, `${baseUrl}/reset-password?token=${token}`);
  }

  // Misma respuesta exista o no la cuenta (evita enumeración de usuarios).
  return {
    ok: true,
    message: "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.",
  };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(parsed.data.token) },
    include: { user: { select: { passwordVersion: true } } },
  });
  const invalidLink = { message: "El enlace es inválido o expiró. Solicita uno nuevo." };
  if (!record || record.expiresAt <= new Date()) return invalidLink;

  const updated = await updatePassword(
    {
      id: record.userId,
      isActive: true,
      passwordVersion: record.user.passwordVersion,
      passwordResetTokens: { some: { id: record.id } },
    },
    parsed.data.password,
  );
  if (!updated) return invalidLink;

  return { ok: true, message: "Contraseña actualizada. Ya puedes iniciar sesión." };
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const access = await getCurrentAccess();
  if (!access.ok) return { message: access.error };

  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const user = await prisma.user.findUnique({
    where: { id: access.user.id },
    select: { passwordHash: true, passwordVersion: true, isActive: true },
  });
  if (!user?.isActive || user.passwordVersion !== access.user.passwordVersion) {
    return { message: "Tu sesión ya no está vigente. Vuelve a iniciar sesión." };
  }
  if (!user.passwordHash || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return { fieldErrors: { currentPassword: ["La contraseña actual es incorrecta."] } };
  }

  const updated = await updatePassword(
    { id: access.user.id, isActive: true, passwordVersion: user.passwordVersion },
    parsed.data.password,
  );
  if (!updated) return { message: "Tu sesión ya no está vigente. Vuelve a iniciar sesión." };

  await signOut({ redirectTo: "/login?contrasena=actualizada" });
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
