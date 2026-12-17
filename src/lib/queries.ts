import { prisma } from "@/lib/prisma";
import { ACTIVE_ORDER_STATUSES, TIMEZONE } from "@/lib/constants";
import { computeProductCosts, suggestPrice, unitCostOf } from "@/lib/costing";
import { loadCoster, loadPricingRules, toProductCostInput } from "@/lib/costing-server";
import { presentationAvailability, productStockInclude } from "@/lib/stock";
import type {
  DashboardStats,
  IngredientDTO,
  OrderDTO,
  PricingRulesDTO,
  ProductDTO,
  RecipeDTO,
  StaffDTO,
  StockItemDTO,
  UserDTO,
  WeekScheduleDTO,
} from "@/types";
import { addDays, todayKey, mondayOf } from "@/lib/schedule";

export async function getUsers(): Promise<UserDTO[]> {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
      role: { select: { name: true } },
    },
  });
  return users.map(({ role, createdAt, email, ...user }) => ({
    ...user,
    username: email,
    role: role.name,
    createdAt: createdAt.toISOString(),
  }));
}

// Personal al que se le asignan turnos: cuentas activas que no son de administración.
export async function getStaff(): Promise<StaffDTO[]> {
  const users = await prisma.user.findMany({
    where: { isActive: true, role: { name: { not: "ADMIN" } } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true },
  });
  return users.map(({ id, name, email }) => ({ id, name: name ?? email }));
}

export async function getWeekSchedule(weekStart: string): Promise<WeekScheduleDTO> {
  const monday = mondayOf(weekStart);
  const rows = await prisma.shift.findMany({
    where: { date: { gte: new Date(monday), lte: new Date(addDays(monday, 6)) } },
    orderBy: [{ date: "asc" }, { startHour: "asc" }, { endHour: "asc" }],
    select: {
      id: true,
      userId: true,
      date: true,
      startHour: true,
      endHour: true,
      user: { select: { name: true, email: true } },
    },
  });
  return {
    weekStart: monday,
    shifts: rows.map(({ user, date, ...shift }) => ({
      ...shift,
      date: date.toISOString().slice(0, 10),
      userName: user.name ?? user.email,
    })),
  };
}

export const getCurrentWeekSchedule = () => getWeekSchedule(todayKey());

// Inicio del día calendario en la zona horaria del negocio (el servidor suele correr en UTC).
function startOfTodayIn(timeZone: string) {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")) - offsetMs);
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const today = { createdAt: { gte: startOfTodayIn(TIMEZONE) }, status: { not: "CANCELADO" } } as const;
  const [sales, ordersToday, activeOrders] = await Promise.all([
    prisma.order.aggregate({
      where: { ...today, paymentMethod: { not: null } },
      _sum: { total: true },
    }),
    prisma.order.count({ where: today }),
    prisma.order.count({ where: { status: { in: [...ACTIVE_ORDER_STATUSES] } } }),
  ]);
  return {
    salesToday: sales._sum.total?.toNumber() ?? 0,
    ordersToday,
    activeOrders,
  };
}

export async function getProducts(): Promise<ProductDTO[]> {
  const [rows, { coster }, rules] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        ...productStockInclude,
        recipe: { select: { id: true } },
      },
    }),
    loadCoster(),
    loadPricingRules(),
  ]);

  const costs = computeProductCosts(rows.map(toProductCostInput), coster);

  return rows.map((p) => {
    const cost = costs.get(p.id) ?? null;
    const targetMarginPercent = p.targetMarginPercent?.toNumber() ?? null;
    const { available, lowStock } = presentationAvailability(p);
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      unit: p.unit,
      price: p.price.toNumber(),
      available,
      lowStock,
      stockItemId: p.stockItemId,
      isActive: p.isActive,
      autoPrice: p.autoPrice,
      packUnits: p.packUnits,
      targetMarginPercent,
      manualCost: p.manualCost?.toNumber() ?? null,
      priceWholesale: p.priceWholesale?.toNumber() ?? null,
      priceFrozenStores: p.priceFrozenStores?.toNumber() ?? null,
      priceMercadoPago: p.priceMercadoPago?.toNumber() ?? null,
      recipeId: p.recipe?.id ?? null,
      components: p.components.map((c) => ({
        productId: c.productId,
        name: c.product.name,
        quantity: c.quantity,
      })),
      unitCost: cost,
      suggestedPrice: cost === null ? null : suggestPrice(cost, rules, targetMarginPercent),
    };
  });
}

export async function getStockItems(): Promise<StockItemDTO[]> {
  const rows = await prisma.stockItem.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
  return rows.map(({ stock, minStock, ...item }) => ({ ...item, stock: Number(stock), minStock: Number(minStock) }));
}

export async function getIngredients(): Promise<IngredientDTO[]> {
  const rows = await prisma.ingredient.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { _count: { select: { recipeItems: true } } },
  });
  return rows.map((i) => {
    const packSize = i.packSize.toNumber();
    const packPrice = i.packPrice.toNumber();
    return {
      id: i.id,
      name: i.name,
      kind: i.kind,
      unit: i.unit,
      packSize,
      packPrice,
      unitCost: unitCostOf({ packSize, packPrice }),
      stock: i.stock.toNumber(),
      minStock: i.minStock.toNumber(),
      isActive: i.isActive,
      recipeCount: i._count.recipeItems,
    };
  });
}

export async function getRecipes(): Promise<RecipeDTO[]> {
  const [rows, { coster }, rules] = await Promise.all([
    prisma.recipe.findMany({
      orderBy: [{ productId: "asc" }, { name: "asc" }],
      include: {
        items: true,
        product: { select: { name: true, targetMarginPercent: true } },
        _count: { select: { usedIn: true } },
      },
    }),
    loadCoster(),
    loadPricingRules(),
  ]);

  return rows.map((r) => {
    const items = r.items.map((i) => ({
      ingredientId: i.ingredientId,
      subRecipeId: i.subRecipeId,
      quantity: i.quantity.toNumber(),
    }));
    const cost = coster.cost({ yieldQty: r.yieldQty, items }, r.id);
    return {
      id: r.id,
      name: r.name,
      yieldQty: r.yieldQty,
      productId: r.productId,
      productName: r.product?.name ?? null,
      usedInCount: r._count.usedIn,
      items,
      lines: cost.lines,
      batchCost: cost.batchCost,
      unitCost: cost.unitCost,
      suggestedPrice: suggestPrice(cost.unitCost, rules, r.product?.targetMarginPercent?.toNumber()),
    };
  });
}

export async function getPricingRules(): Promise<PricingRulesDTO> {
  return loadPricingRules();
}

export async function getOrders(limit = 100): Promise<OrderDTO[]> {
  const rows = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { items: true, deliveryAddress: true, createdBy: { select: { name: true } } },
  });
  return rows.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    paymentMethod: o.paymentMethod,
    isWeb: o.createdById === null,
    deliveryZone: o.deliveryZone,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    subtotal: o.subtotal.toNumber(),
    deliveryFee: o.deliveryFee.toNumber(),
    total: o.total.toNumber(),
    createdAt: o.createdAt.toISOString(),
    createdByName: o.createdBy?.name ?? null,
    items: o.items.map((i) => ({
      id: i.id,
      productName: i.productName,
      unitPrice: i.unitPrice.toNumber(),
      quantity: i.quantity,
      lineTotal: i.lineTotal.toNumber(),
    })),
    address: o.deliveryAddress && {
      street: o.deliveryAddress.street,
      streetNumber: o.deliveryAddress.streetNumber,
      apartment: o.deliveryAddress.apartment,
      city: o.deliveryAddress.city,
      notes: o.deliveryAddress.notes,
    },
  }));
}
