import type { IngredientKind, OrderStatus, PaymentMethod } from "@/lib/constants";
import type { RecipeCostLine, RecipeItemInput } from "@/lib/costing";
import type { RoleName } from "@/lib/permissions";

export interface UserDTO {
  id: string;
  name: string | null;
  username: string;
  role: RoleName;
  isActive: boolean;
  createdAt: string;
}

export interface ProductDTO {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  price: number;
  available: number;
  lowStock: boolean;
  stockItemId: string | null;
  isActive: boolean;
  autoPrice: boolean;
  packUnits: number;
  // null usa el % de ganancia de las pautas globales.
  targetMarginPercent: number | null;
  manualCost: number | null;
  priceWholesale: number | null;
  priceFrozenStores: number | null;
  priceMercadoPago: number | null;
  recipeId: string | null;
  // Con componentes es una promo/combo: su disponibilidad depende de sus productos.
  components: { productId: string; name: string; quantity: number }[];
  // Costo de producción por unidad de venta; null si no hay receta, componentes ni costo manual.
  unitCost: number | null;
  // Precio ideal según costo, merma y % de ganancia objetivo.
  suggestedPrice: number | null;
}

export interface StockItemDTO {
  id: string;
  name: string;
  stock: number;
  minStock: number;
}

export interface IngredientDTO {
  id: string;
  name: string;
  kind: IngredientKind;
  unit: string;
  packSize: number;
  packPrice: number;
  unitCost: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  recipeCount: number;
}

export interface RecipeDTO {
  id: string;
  name: string;
  yieldQty: number;
  productId: string | null;
  productName: string | null;
  // Cuántas recetas usan esta como ingrediente.
  usedInCount: number;
  items: RecipeItemInput[];
  lines: RecipeCostLine[];
  batchCost: number;
  unitCost: number;
  suggestedPrice: number;
}

export interface PricingRulesDTO {
  markupPercent: number;
  wastePercent: number;
  roundTo: number;
}

export interface OrderItemDTO {
  id: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDTO {
  id: string;
  number: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod | null;
  isWeb: boolean;
  deliveryZone: string | null;
  customerName: string;
  customerPhone: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
  createdByName: string | null;
  items: OrderItemDTO[];
  address: {
    street: string;
    streetNumber: string;
    apartment: string | null;
    city: string | null;
    notes: string | null;
  } | null;
}

export interface ShiftDTO {
  id: string;
  userId: string;
  userName: string;
  // YYYY-MM-DD
  date: string;
  startHour: number;
  endHour: number;
}

export interface StaffDTO {
  id: string;
  name: string;
}

export interface WeekScheduleDTO {
  weekStart: string;
  shifts: ShiftDTO[];
}

export interface DashboardStats {
  salesToday: number;
  ordersToday: number;
  activeOrders: number;
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };
