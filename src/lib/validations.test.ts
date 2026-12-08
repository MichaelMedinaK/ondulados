import assert from "node:assert/strict";
import { test } from "node:test";
import { orderSchema, type OrderInput } from "./validations";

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
