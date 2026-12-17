interface StockSource {
  id: string;
  name: string;
  stock: bigint;
  minStock: bigint;
}

interface Presentation {
  packUnits: number;
  stockItem: StockSource | null;
}

export interface StockedProduct extends Presentation {
  usesLegacyCosting: boolean;
  components: { quantity: number; product: Presentation }[];
}

export const activeMenuProduct = { isActive: true, usesLegacyCosting: false, stockItemId: { not: null } } as const;

export const productStockInclude = {
  stockItem: true,
  components: {
    orderBy: { product: { name: "asc" } },
    include: { product: { select: { name: true, packUnits: true, stockItem: true } } },
  },
} as const;

export function stockRequirements(lines: { product: StockedProduct; quantity: number }[]) {
  const moves = new Map<string, { source: StockSource; units: bigint }>();
  for (const { product, quantity } of lines) {
    const parts = product.usesLegacyCosting && product.components.length
      ? product.components
      : [{ product, quantity: 1 }];
    for (const part of parts) {
      const source = part.product.stockItem;
      if (!source) return null;
      const units = BigInt(quantity) * BigInt(part.quantity) * BigInt(part.product.packUnits);
      moves.set(source.id, { source, units: (moves.get(source.id)?.units ?? BigInt(0)) + units });
    }
  }
  return moves;
}

export function presentationAvailability(product: StockedProduct) {
  const moves = stockRequirements([{ product, quantity: 1 }]);
  if (!moves) return { available: 0, lowStock: false };
  const requirements = [...moves.values()];
  return {
    available: Math.min(...requirements.map(({ source, units }) => Number(source.stock / units))),
    lowStock: requirements.some(({ source }) => source.stock <= source.minStock),
  };
}
