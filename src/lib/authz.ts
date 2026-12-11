import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, ROLE_PERMISSIONS, type Permission, type RoleName } from "@/lib/permissions";

const FORBIDDEN = { ok: false, error: "No tienes permisos para realizar esta acción." } as const;

// Los cambios de rol y las bajas se aplican aunque la sesión JWT siga vigente.
export async function getCurrentAccess() {
  const session = await auth();
  if (!session?.user.id) {
    return { ok: false, reason: "anonymous", error: "Sesión expirada. Inicia sesión nuevamente." } as const;
  }

  const current = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      passwordVersion: true,
      role: { select: { name: true, permissions: true } },
    },
  });
  if (!current?.isActive) {
    return { ok: false, reason: "inactive", error: "Tu cuenta no está disponible. Contacta a un administrador." } as const;
  }
  if (current.passwordVersion !== session.user.passwordVersion) {
    return { ok: false, reason: "password_changed", error: "Tu contraseña cambió. Vuelve a iniciar sesión." } as const;
  }

  const { id, name, email, role } = current;
  return {
    ok: true as const,
    user: {
      id,
      name: name ?? email,
      role: role.name,
      passwordVersion: current.passwordVersion,
      permissions: role.name === "ADMIN" ? [...ROLE_PERMISSIONS.ADMIN] : role.permissions,
    },
  };
}

export async function authorize(permission: Permission) {
  const access = await getCurrentAccess();
  if (!access.ok) return access;
  return hasPermission(access.user.permissions, permission) ? access : FORBIDDEN;
}

export async function authorizeAdmin() {
  const access = await getCurrentAccess();
  if (!access.ok) return access;
  return access.user.role === "ADMIN" ? access : FORBIDDEN;
}

// Quienes pueden cargar y editar los horarios del personal.
export const SCHEDULE_EDITOR_ROLES: readonly RoleName[] = ["ADMIN", "GASTRONOMICO"];

export async function authorizeScheduleEditor() {
  const access = await getCurrentAccess();
  if (!access.ok) return access;
  return SCHEDULE_EDITOR_ROLES.includes(access.user.role) ? access : FORBIDDEN;
}
