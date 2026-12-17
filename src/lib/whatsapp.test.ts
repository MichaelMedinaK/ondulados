import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCurrency } from "./format";
import { orderWhatsappLink } from "./whatsapp";

test("order WhatsApp link targets the customer and encodes the order and delivery preference", () => {
  const order = {
    number: 42,
    customerPhone: "+5491112345678",
    items: [{ id: "line", productName: "Clásico & queso", quantity: 2, unitPrice: 2500, lineTotal: 5000 }],
    subtotal: 5000,
    deliveryZone: "Caballito",
    requestedDelivery: { date: "2027-01-20", time: "15:30" },
  };
  const href = orderWhatsappLink(order);
  assert.ok(href);
  const url = new URL(href);
  assert.equal(url.origin + url.pathname, "https://wa.me/5491112345678");
  const message = url.searchParams.get("text") ?? "";
  assert.match(message, /pedido #42/);
  assert.ok(message.includes(`2 × Clásico & queso — ${formatCurrency(5000)}`));
  assert.match(message, /20\/01\/2027 a las 15:30/);
  assert.match(message, /delivery depende de la zona/);
  assert.match(orderWhatsappLink({ ...order, deliveryZone: null, requestedDelivery: null }) ?? "", /Retiro/);
});
