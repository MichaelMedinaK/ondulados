import assert from "node:assert/strict";
import { test } from "node:test";
import { presentationAvailability, stockRequirements, type StockedProduct } from "./stock";

const tequenos = { id: "tequenos", name: "Tequeños", stock: BigInt(192), minStock: BigInt(12) };
const pack6 = { packUnits: 6, stockItem: tequenos, usesLegacyCosting: false, components: [] };
const pack12 = { ...pack6, packUnits: 12 };

test("shared stock yields only complete presentations for each size", () => {
  assert.equal(presentationAvailability(pack6).available, 32);
  assert.equal(presentationAvailability(pack12).available, 16);

  const remaining = { ...tequenos, stock: BigInt(181) };
  assert.equal(presentationAvailability({ ...pack12, stockItem: remaining }).available, 15);
});

test("an order aggregates physical units across presentations", () => {
  const moves = stockRequirements([
    { product: pack6, quantity: 3 },
    { product: pack12, quantity: 2 },
  ]);
  assert.ok(moves);
  assert.equal(moves.size, 1);
  assert.equal(moves.get(tequenos.id)?.units, BigInt(42));
});

test("a combo merges components sharing stock before checking its limiting article", () => {
  const salsa = { id: "salsa", name: "Salsa", stock: BigInt(25), minStock: BigInt(0) };
  const combo: StockedProduct = {
    packUnits: 1,
    stockItem: null,
    usesLegacyCosting: true,
    components: [
      { product: pack6, quantity: 2 },
      { product: pack12, quantity: 1 },
      { product: { packUnits: 1, stockItem: salsa }, quantity: 2 },
    ],
  };
  assert.equal(presentationAvailability(combo).available, 8);
  salsa.stock = BigInt(7);
  assert.equal(presentationAvailability(combo).available, 3);
});

test("a converted product sells against its own linked stock, not the preserved combo components", () => {
  const comboStock = { id: "cajas", name: "Cajas listas", stock: BigInt(20), minStock: BigInt(0) };
  const converted: StockedProduct = {
    packUnits: 4,
    stockItem: comboStock,
    usesLegacyCosting: false,
    components: [{ product: pack6, quantity: 2 }],
  };
  assert.equal(presentationAvailability(converted).available, 5);
  const moves = stockRequirements([{ product: converted, quantity: 2 }]);
  assert.deepEqual([...moves ?? []], [["cajas", { source: comboStock, units: BigInt(8) }]]);
});
