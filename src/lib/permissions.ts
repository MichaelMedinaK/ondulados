// Sin imports de Prisma: este módulo también se ejecuta en el runtime Edge (middleware).

export const ROLE_NAMES = ["ADMIN", "GASTRONOMICO", "OPERADOR"] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export const PERMISSIONS = [
  "STOCK_READ",
  "STOCK_WRITE",
  "ORDER_CREATE",
  "ORDER_READ",
  "ORDER_UPDATE_STATUS",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<RoleName, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  GASTRONOMICO: [
    "STOCK_READ",
    "STOCK_WRITE",
    "ORDER_CREATE",
    "ORDER_READ",
    "ORDER_UPDATE_STATUS",
  ],
  OPERADOR: ["STOCK_READ", "ORDER_CREATE", "ORDER_READ", "ORDER_UPDATE_STATUS"],
};

export const ROLE_DESCRIPTIONS: Record<RoleName, string> = {
  ADMIN: "Acceso total",
  GASTRONOMICO: "Gestiona stock, ventas y pedidos",
  OPERADOR: "Registra ventas y actualiza pedidos; stock solo lectura",
};

// Rol asignado en el auto-registro (el menos privilegiado con acceso operativo).
export const DEFAULT_ROLE: RoleName = "OPERADOR";

// Prefijos de ruta restringidos por rol (los no listados solo requieren sesión).
export const ROLE_ROUTES: Record<string, readonly RoleName[]> = {
  "/admin": ["ADMIN"],
};

export function hasPermission(
  permissions: readonly Permission[] | undefined,
  permission: Permission,
): boolean {
  return !!permissions?.includes(permission);
}
