import { auth } from "@/auth";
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
