import assert from "node:assert/strict";
import { test } from "node:test";
import { isFutureDelivery, orderSchema, productSchema, updateStockItemSchema, webOrderSchema, type OrderInput } from "./validations";

const delivery: OrderInput = {
  customerName: "Cliente de prueba",
  customerPhone: "",
  paymentMethod: "EFECTIVO",
  deliveryFee: 1500,
  address: { street: "San Martin", streetNumber: "123" },
  items: [{ productId: "producto-1", quantity: 2 }],
};

test("delivery preserves its address and shipping fee", () => {
  const parsed = orderSchema.parse(delivery);
  assert.equal(parsed.address?.street, "San Martin");
  assert.equal(parsed.address?.streetNumber, "123");
  assert.equal(parsed.deliveryFee, 1500);
});

test("pickup accepts an explicit null address with no shipping fee", () => {
  const parsed = orderSchema.parse({ ...delivery, address: null, deliveryFee: 0 });
  assert.equal(parsed.address, null);
  assert.equal(parsed.deliveryFee, 0);
  assert.equal(parsed.items[0].quantity, 2);
});

test("pickup rejects a shipping charge", () => {
  const parsed = orderSchema.safeParse({ ...delivery, address: null });
  assert.equal(parsed.success, false);
  if (!parsed.success) assert.deepEqual(parsed.error.issues[0].path, ["deliveryFee"]);
});

test("delivery still requires a street and number", () => {
  const parsed = orderSchema.safeParse({ ...delivery, address: { street: "", streetNumber: "" } });
  assert.equal(parsed.success, false);
  if (!parsed.success) {
    assert.deepEqual(parsed.error.issues.map((issue) => issue.path), [
      ["address", "street"],
      ["address", "streetNumber"],
    ]);
  }
  assert.equal(orderSchema.safeParse({ ...delivery, address: undefined }).success, false);
});

test("pickup still requires a customer and products", () => {
  const parsed = orderSchema.safeParse({
    ...delivery, address: null, deliveryFee: 0, customerName: "", items: [],
  });
  assert.equal(parsed.success, false);
  if (!parsed.success) {
    assert.deepEqual(parsed.error.issues.map((issue) => issue.path), [["customerName"], ["items"]]);
  }
});

test("a catalog presentation needs a stock article and a positive whole pack size", () => {
  const product = { name: "Tequeños x12", unit: "u", price: 2000, isActive: true, packUnits: 12 };
  assert.equal(productSchema.safeParse(product).success, false);
  assert.equal(productSchema.safeParse({ ...product, stockItemId: "tequenos", packUnits: 0 }).success, false);
  assert.equal(productSchema.safeParse({ ...product, stockItemId: "tequenos", packUnits: 1.5 }).success, false);
  const parsed = productSchema.parse({ ...product, stockItemId: "tequenos", stock: 999 });
  assert.equal(parsed.stockItemId, "tequenos");
  assert.equal("stock" in parsed, false);
});

test("conversion requires an existing product ID, linked stock and an explicit manual cost", () => {
  const product = { id: "anterior", name: "Tequeños x12", unit: "u", price: 2000, isActive: true, packUnits: 12, stockItemId: "tequenos", convertLegacy: true };
  assert.equal(productSchema.safeParse(product).success, false);
  assert.equal(productSchema.safeParse({ ...product, id: undefined, manualCost: 0 }).success, false);
  assert.equal(productSchema.safeParse({ ...product, stockItemId: "", manualCost: 0 }).success, false);
  assert.equal(productSchema.parse({ ...product, manualCost: 0 }).manualCost, 0);
});

test("editing a stock article accepts zero units but rejects a missing or fractional count", () => {
  const article = { stockItemId: "tequenos", previousStock: 20, name: " Tequeños de queso ", stock: "0", minStock: "3" };
  assert.deepEqual(updateStockItemSchema.parse(article), { ...article, name: "Tequeños de queso", stock: 0, minStock: 3 });
  for (const stock of ["", null, "-1", "1.5"]) {
    assert.equal(updateStockItemSchema.safeParse({ ...article, stock }).success, false);
  }
});

const webOrder = {
  customerName: "Cliente web",
  customerPhone: "+54 (9) 11 1234-5678",
  delivery: {
    zone: " Caballito ",
    address: { street: " Acoyte ", streetNumber: "123" },
    date: "2027-01-20",
    time: "15:30",
  },
  items: [{ productId: "producto-1", quantity: 2 }],
};

test("web orders normalize WhatsApp and accept delivery by zone or pickup without payment", () => {
  const parsed = webOrderSchema.parse({ ...webOrder, paymentMethod: "TARJETA", deliveryFee: 1, total: 1 });
  assert.deepEqual(parsed, {
    ...webOrder,
    customerPhone: "+5491112345678",
    delivery: {
      ...webOrder.delivery,
      zone: "Caballito",
      address: { street: "Acoyte", streetNumber: "123", apartment: null, city: null, notes: null },
    },
  });
  assert.equal(webOrderSchema.parse({ ...webOrder, delivery: null }).delivery, null);
});

test("web orders reject ambiguous phone numbers, blank zones and duplicate product lines", () => {
  for (const change of [
    { customerPhone: "11 1234 5678" },
    { delivery: { ...webOrder.delivery, zone: " " } },
    { delivery: { ...webOrder.delivery, address: { ...webOrder.delivery.address, streetNumber: "" } } },
    { delivery: { ...webOrder.delivery, date: "2027-02-29" } },
    { delivery: { ...webOrder.delivery, time: "24:00" } },
    { items: [] },
    { items: [...webOrder.items, ...webOrder.items] },
  ]) {
    assert.equal(webOrderSchema.safeParse({ ...webOrder, ...change }).success, false);
  }
});

test("delivery must be in the future in Buenos Aires even when UTC is already the next day", () => {
  const now = new Date("2027-01-21T01:30:00Z");
  assert.equal(isFutureDelivery("2027-01-20", "22:30", now), false);
  assert.equal(isFutureDelivery("2027-01-20", "22:31", now), true);
  assert.equal(isFutureDelivery("2027-01-21", "00:00", now), true);
});
