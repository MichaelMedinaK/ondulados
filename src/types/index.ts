import type { IngredientKind, OrderStatus, PaymentMethod } from "@/lib/constants";
import type { RecipeCostLine } from "@/lib/costing";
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
  stock: number;
  minStock: number;
  isActive: boolean;
  autoPrice: boolean;
  // Presentes solo si el producto tiene receta cargada.
  recipeId: string | null;
  unitCost: number | null;
  suggestedPrice: number | null;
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
  baseRecipeId: string | null;
  baseRecipeName: string | null;
  productId: string | null;
  productName: string | null;
  variantCount: number;
  items: { ingredientId: string; quantity: number }[];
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
  paymentMethod: PaymentMethod;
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

export interface DashboardStats {
  salesToday: number;
  ordersToday: number;
  activeOrders: number;
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };
