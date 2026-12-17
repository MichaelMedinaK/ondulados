"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { authorizeAdmin } from "@/lib/authz";
import { hashPassword, updatePassword } from "@/lib/passwords";
import type { FormState } from "@/actions/auth";
import {
  changeUserRoleSchema,
  createUserSchema,
  resetUserPasswordSchema,
  setUserActiveSchema,
  type CreateUserInput,
} from "@/lib/validations";
import type { ActionResult } from "@/types";
import type { RoleName } from "@/lib/permissions";

const USERS_PATH = "/gestion/admin/usuarios";
const SELF_CHANGE_ERROR = "No puedes modificar tu propio rol ni desactivar tu propia cuenta.";

const hasPrismaCode = (error: unknown, code: string) =>
  typeof error === "object" && error !== null && "code" in error && error.code === code;

export async function createUser(input: CreateUserInput): Promise<ActionResult> {
  const authz = await authorizeAdmin();
  if (!authz.ok) return authz;

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { name, username, password, role } = parsed.data;

  try {
    await prisma.user.create({
      data: {
        name,
        email: username,
        passwordHash: await hashPassword(password),
        role: { connect: { name: role } },
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) return { ok: false, error: "Ya existe un usuario con ese nombre." };
    throw error;
  }

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function changeUserRole(input: { userId: string; role: RoleName }): Promise<ActionResult> {
  const authz = await authorizeAdmin();
  if (!authz.ok) return authz;

  const parsed = changeUserRoleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { userId, role } = parsed.data;
  if (userId === authz.user.id) return { ok: false, error: SELF_CHANGE_ERROR };

  try {
    await prisma.user.update({ where: { id: userId }, data: { role: { connect: { name: role } } } });
  } catch (error) {
    if (hasPrismaCode(error, "P2025")) return { ok: false, error: "El usuario no existe." };
    throw error;
  }

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function setUserActive(input: { userId: string; isActive: boolean }): Promise<ActionResult> {
  const authz = await authorizeAdmin();
  if (!authz.ok) return authz;

  const parsed = setUserActiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { userId, isActive } = parsed.data;
  if (userId === authz.user.id) return { ok: false, error: SELF_CHANGE_ERROR };

  const { count } = await prisma.user.updateMany({ where: { id: userId }, data: { isActive } });
  if (count === 0) return { ok: false, error: "El usuario no existe." };

  revalidatePath(USERS_PATH);
  return { ok: true };
}

export async function resetUserPasswordAction(
  userId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const authz = await authorizeAdmin();
  if (!authz.ok) return { message: authz.error };

  if (userId === authz.user.id) return { message: "Cambia tu propia contraseña desde Mi contraseña." };
  if (typeof userId !== "string" || !userId) return { message: "Selecciona un usuario válido." };

  const parsed = resetUserPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const updated = await updatePassword({ id: userId }, parsed.data.password);
  if (!updated) return { message: "El usuario no existe." };

  return { ok: true, message: "Contraseña restablecida. El usuario deberá volver a iniciar sesión." };
}
