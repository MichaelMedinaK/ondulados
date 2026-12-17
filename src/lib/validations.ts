import { z } from "zod";
import { INGREDIENT_KINDS, PAYMENT_METHODS, TIMEZONE } from "./constants";
import { ROLE_NAMES } from "./permissions";
import { CLOSE_HOUR, formatHour, isValidDateKey, OPEN_HOUR, todayKey } from "./schedule";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : null));

// Los selects envían "" cuando no hay elección; se normaliza a null.
const nullableId = z
  .string()
  .max(40)
  .nullish()
  .transform((v) => (v ? v : null));

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Correo electrónico inválido.")
  .max(254);

// Identificador de acceso: puede ser un correo o un usuario simple (ej. "administrador").
const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo 3 caracteres.")
  .max(254, "Máximo 254 caracteres.")
  .regex(/^\S+$/, "No puede contener espacios.");

// bcrypt trunca a 72 bytes
const password = z
  .string()
  .min(8, "Mínimo 8 caracteres.")
  .regex(/[A-Za-z]/, "Debe incluir al menos una letra.")
  .regex(/\d/, "Debe incluir al menos un número.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Máximo 72 bytes; algunos caracteres ocupan más de un byte.");

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(72),
});

const name = z.string().trim().min(2, "Ingresa tu nombre.").max(80);

// Validación por campo para feedback en tiempo real en los formularios.
export const authFields = { name, email, username, password };

export const firstError = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0].message;
};

const role = z.enum(ROLE_NAMES, { message: "Selecciona un rol." });

export const createUserSchema = z.object({ name, username, password, role });

export const changeUserRoleSchema = z.object({ userId: z.string().min(1), role });

export const setUserActiveSchema = z.object({ userId: z.string().min(1), isActive: z.boolean() });

export const forgotPasswordSchema = z.object({ email });

const newPasswordSchema = z.object({ password, confirmPassword: z.string() });
const passwordsMatch = ({ password, confirmPassword }: z.infer<typeof newPasswordSchema>) =>
  password === confirmPassword;
const confirmationError = {
  path: ["confirmPassword"],
  message: "Las contraseñas no coinciden.",
};

export const resetUserPasswordSchema = newPasswordSchema.refine(passwordsMatch, confirmationError);

export const changePasswordSchema = newPasswordSchema
  .extend({ currentPassword: z.string().min(1, "Ingresa tu contraseña actual.").max(72) })
  .refine(passwordsMatch, confirmationError);

export const resetPasswordSchema = newPasswordSchema
  .extend({ token: z.string().min(1) })
  .refine(passwordsMatch, confirmationError);

const recipeItemsSchema = z
  .array(
    z
      .object({
        ingredientId: nullableId,
        subRecipeId: nullableId,
        quantity: z.coerce
          .number()
          .positive("Las cantidades deben ser mayores a 0.")
          .max(10_000_000),
      })
      .refine((i) => !!i.ingredientId !== !!i.subRecipeId, "Cada renglón debe ser un insumo o una receta."),
  )
  .max(100, "Demasiados renglones en la receta.")
  .refine((items) => {
    const keys = items.map((i) => i.ingredientId ?? `r:${i.subRecipeId}`);
    return new Set(keys).size === keys.length;
  }, "Hay insumos o recetas repetidos.");

const recipeYieldSchema = z.coerce
  .number()
  .int("El rinde debe ser entero.")
  .min(1, "El rinde debe ser al menos 1.")
  .max(100_000);

const optionalMoney = z.coerce
  .number()
  .min(0, "Los montos no pueden ser negativos.")
  .max(99_999_999.99)
  .nullish()
  .transform((v) => v ?? null);

export const productSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Ingresa el nombre del producto.").max(120),
  sku: optionalText(40),
  category: optionalText(60),
  unit: z.string().trim().min(1, "Ingresa la unidad.").max(10),
  price: z.coerce.number().min(0, "El precio no puede ser negativo.").max(99_999_999.99),
  isActive: z.boolean(),
  packUnits: z.coerce
    .number()
    .int("Las unidades por presentación deben ser enteras.")
    .min(1, "La presentación trae al menos 1 unidad.")
    .max(10_000),
  manualCost: optionalMoney,
  stockItemId: z.string().trim().min(1, "Vinculá un artículo de stock a la presentación."),
  priceWholesale: optionalMoney,
  priceFrozenStores: optionalMoney,
  priceMercadoPago: optionalMoney,
  convertLegacy: z.boolean().optional(),
}).refine(({ id, convertLegacy, manualCost }) => !convertLegacy || (!!id && manualCost !== null), {
  path: ["manualCost"],
  message: "Para convertir el producto, ingresá su costo real por presentación.",
});

const requiredNumber = z.union([z.number(), z.string().trim().min(1, "Ingresá la cantidad.")]).transform(Number);
const minStock = requiredNumber.pipe(z.number().int("El mínimo debe ser entero.").min(0, "El mínimo no puede ser negativo.").max(Number.MAX_SAFE_INTEGER));
const stockCount = requiredNumber.pipe(z.number().int("El stock debe ser entero.").min(0, "El stock no puede ser negativo.").max(Number.MAX_SAFE_INTEGER));

export const stockItemSchema = z.object({
  name: z.string().trim().min(2, "Ingresa el nombre del artículo.").max(120),
  stock: stockCount,
  minStock,
});

export const updateStockItemSchema = stockItemSchema.extend({
  stockItemId: z.string().min(1),
  previousStock: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});

export const adjustStockSchema = z.object({
  stockItemId: z.string().min(1),
  delta: z.coerce
    .number()
    .int("La cantidad debe ser entera.")
    .refine((n) => n !== 0, "La cantidad no puede ser 0.")
    .refine((n) => Math.abs(n) <= 1_000_000, "Cantidad fuera de rango."),
});

export const ingredientSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Ingresa el nombre del insumo.").max(80),
  kind: z.enum(INGREDIENT_KINDS, { message: "Selecciona el tipo de insumo." }),
  unit: z.string().trim().min(1, "Ingresa la unidad.").max(10),
  packSize: z.coerce
    .number()
    .positive("El contenido del lote debe ser mayor a 0.")
    .max(10_000_000),
  packPrice: z.coerce.number().min(0, "El precio del lote no puede ser negativo.").max(100_000_000),
  stock: z.coerce.number().min(0, "El stock no puede ser negativo.").max(10_000_000),
  minStock: z.coerce.number().min(0).max(10_000_000),
  isActive: z.boolean(),
});

export const adjustIngredientStockSchema = z.object({
  ingredientId: z.string().min(1),
  delta: z.coerce
    .number()
    .refine((n) => n !== 0, "La cantidad no puede ser 0.")
    .refine((n) => Math.abs(n) <= 10_000_000, "Cantidad fuera de rango."),
});

export const recipeSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Ingresa el nombre de la receta.").max(120),
  yieldQty: recipeYieldSchema,
  productId: nullableId,
  items: recipeItemsSchema,
});

export const pricingSettingsSchema = z.object({
  markupPercent: z.coerce
    .number()
    .min(0, "El margen no puede ser negativo.")
    .max(1000, "Margen fuera de rango."),
  wastePercent: z.coerce.number().min(0, "La merma no puede ser negativa.").max(100),
  roundTo: z.coerce
    .number()
    .int("El redondeo debe ser entero.")
    .min(0, "El redondeo no puede ser negativo.")
    .max(100_000),
});

const customerName = z.string().trim().min(2, "Ingresa el nombre del cliente.").max(100);
const dateKey = z.string().refine(isValidDateKey, "Fecha inválida.");
const deliveryAddressSchema = z.object({
  street: z.string().trim().min(2, "Ingresá la calle.").max(120),
  streetNumber: z.string().trim().min(1, "Ingresá la numeración.").max(20),
  apartment: optionalText(30),
  city: optionalText(80),
  notes: optionalText(300),
});

export const orderSchema = z.object({
  customerName,
  customerPhone: optionalText(30),
  paymentMethod: z.enum(PAYMENT_METHODS, { message: "Selecciona un método de pago." }),
  deliveryFee: z.coerce.number().min(0, "El envío no puede ser negativo.").max(10_000_000),
  // null identifica retiro en local; las entregas siguen exigiendo calle y número.
  address: deliveryAddressSchema.nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(999),
      }),
    )
    .min(1, "Agrega al menos un producto."),
}).refine(({ address, deliveryFee }) => address !== null || deliveryFee === 0, {
  path: ["deliveryFee"],
  message: "El retiro en local no tiene costo de envío.",
});

export const MAX_WEB_ORDER_LINES = 30;

const deliveryClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function isFutureDelivery(date: string, time: string, now = new Date()) {
  const today = todayKey(TIMEZONE, now);
  return date > today || (date === today && time > deliveryClock.format(now));
}

export const webOrderSchema = z.object({
  customerName,
  customerPhone: z.string().trim().max(30)
    .transform((value) => value.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Ingresa tu WhatsApp con código de país, por ejemplo +54 9 11 1234 5678.")),
  delivery: z.object({
    zone: z.string().trim().min(2, "Ingresá tu barrio o localidad.").max(80),
    address: deliveryAddressSchema,
    date: dateKey,
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Elegí una hora válida."),
  }).nullable(),
  items: z.array(z.object({
    productId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(999),
  })).min(1, "Agrega al menos un producto.").max(MAX_WEB_ORDER_LINES)
    .refine((items) => new Set(items.map(({ productId }) => productId)).size === items.length, "No repitas productos en el pedido."),
});

export const shiftSchema = z
  .object({
    id: z.string().min(1).optional(),
    userId: z.string().min(1, "Selecciona un empleado."),
    date: dateKey,
    startHour: z.coerce
      .number()
      .int()
      .min(OPEN_HOUR, `El local abre a las ${formatHour(OPEN_HOUR)}.`)
      .max(CLOSE_HOUR - 1),
    endHour: z.coerce
      .number()
      .int()
      .min(OPEN_HOUR + 1)
      .max(CLOSE_HOUR, `El local cierra a las ${formatHour(CLOSE_HOUR)}.`),
  })
  .refine((s) => s.endHour > s.startHour, {
    path: ["endHour"],
    message: "El fin del turno debe ser posterior al inicio.",
  });
export const deleteShiftSchema = z.object({ id: z.string().min(1) });

export const weekSchema = z.object({ weekStart: dateKey });

export type CreateUserInput = z.input<typeof createUserSchema>;
export type ProductInput = z.input<typeof productSchema>;
export type StockItemInput = z.input<typeof stockItemSchema>;
export type UpdateStockItemInput = z.input<typeof updateStockItemSchema>;
export type OrderInput = z.input<typeof orderSchema>;
export type WebOrderInput = z.input<typeof webOrderSchema>;
export type IngredientInput = z.input<typeof ingredientSchema>;
export type RecipeInput = z.input<typeof recipeSchema>;
export type PricingSettingsInput = z.input<typeof pricingSettingsSchema>;
export type ShiftInput = z.input<typeof shiftSchema>;
