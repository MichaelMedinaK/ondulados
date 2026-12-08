import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Permission } from "@/lib/permissions";

// Verificación server-side para Server Actions; el middleware solo cubre navegación.
export async function authorize(permission: Permission) {
  const session = await auth();
  if (!session?.user) {
    return { ok: false as const, error: "Sesión expirada. Inicia sesión nuevamente." };
  }
  if (!hasPermission(session.user.permissions, permission)) {
    return { ok: false as const, error: "No tienes permisos para realizar esta acción." };
  }
  return { ok: true as const, user: session.user };
}

// ADMIN y GASTRONOMICO comparten todos los permisos, así que el rol se valida contra la BD:
// el JWT dura 12 h y un admin degradado o desactivado debe perder acceso de inmediato.
export async function authorizeAdmin() {
  const session = await auth();
  if (!session?.user) {
    return { ok: false as const, error: "Sesión expirada. Inicia sesión nuevamente." };
  }
  const current = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, role: { select: { name: true } } },
  });
  if (!current?.isActive || current.role.name !== "ADMIN") {
    return { ok: false as const, error: "No tienes permisos para realizar esta acción." };
  }
  return { ok: true as const, user: session.user };
}
