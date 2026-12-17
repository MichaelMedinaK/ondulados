export const ORDER_STATUSES = [
  "NUEVO",
  "EN_PREPARACION",
  "LISTO",
  "FINALIZADO",
  "CANCELADO",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["EFECTIVO", "TRANSFERENCIA", "TARJETA"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INGREDIENT_KINDS = ["INSUMO", "PACKAGING", "MANO_DE_OBRA", "SERVICIO"] as const;
export type IngredientKind = (typeof INGREDIENT_KINDS)[number];

export const INGREDIENT_KIND_LABEL: Record<IngredientKind, string> = {
  INSUMO: "Insumo",
  PACKAGING: "Packaging",
  MANO_DE_OBRA: "Mano de obra",
  SERVICIO: "Servicio",
};

/** Etiqueta de un renglón de costo, que también puede ser una sub-receta. */
export const COST_LINE_KIND_LABEL: Record<IngredientKind | "RECETA", string> = {
  ...INGREDIENT_KIND_LABEL,
  RECETA: "Receta",
};

// Solo lo que es físico se descuenta del stock al vender.
export const STOCKED_INGREDIENT_KINDS: readonly IngredientKind[] = ["INSUMO", "PACKAGING"];

export const INGREDIENT_UNITS = ["g", "ml", "u", "h"] as const;

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  NUEVO: "Nuevo",
  EN_PREPARACION: "En preparación",
  LISTO: "Listo",
  FINALIZADO: "Finalizado",
  CANCELADO: "Cancelado",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  TARJETA: "Tarjeta",
};

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  NUEVO: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["LISTO", "CANCELADO"],
  LISTO: ["FINALIZADO", "CANCELADO"],
  FINALIZADO: [],
  CANCELADO: [],
};

export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  "NUEVO",
  "EN_PREPARACION",
  "LISTO",
];

export const DEFAULT_DELIVERY_FEE = 0;
export const CURRENCY = "ARS";
export const LOCALE = "es-AR";
export const TIMEZONE = "America/Argentina/Buenos_Aires";

// Pautas de precio por defecto: costo + 30 % y redondeo al múltiplo de $100.
export const DEFAULT_PRICING_RULES = {
  markupPercent: 30,
  wastePercent: 0,
  roundTo: 100,
} as const;

// Minutos desde el ingreso a partir de los cuales un pedido activo se marca demorado.
export const ORDER_WARN_MINUTES = 20;
export const ORDER_LATE_MINUTES = 40;

// Los cancelados se conservan en el historial sin abrir una columna adicional.
export const BOARD_COLUMNS = [
  { id: "NUEVO", label: "Nuevos", statuses: ["NUEVO"] },
  { id: "EN_PREPARACION", label: "En preparación", statuses: ["EN_PREPARACION"] },
  { id: "LISTO", label: "Listos", statuses: ["LISTO"] },
  { id: "FINALIZADOS", label: "Finalizados", statuses: ["FINALIZADO", "CANCELADO"] },
] as const satisfies readonly { id: string; label: string; statuses: readonly OrderStatus[] }[];
export type BoardColumnId = (typeof BOARD_COLUMNS)[number]["id"];
