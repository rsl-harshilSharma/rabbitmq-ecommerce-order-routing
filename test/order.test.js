const test = require("node:test");
const assert = require("node:assert/strict");

const { createOrder, parseOrder, routingKeyFor } = require("../src/order");
const { IdempotencyGuard } = require("../src/idempotency");
const { createHandler } = require("../src/consumer");
const { assertTopology } = require("../src/topology");

test("creates a uniquely identified order with the required event fields", () => {
  const order = createOrder({ category: "electronics", quantity: 2 });

  assert.ok(order.order_id);
  assert.equal(order.category, "electronics");
  assert.equal(order.quantity, 2);
  assert.ok(order.order_time);
  assert.equal(order.order_status, "PLACED");
  assert.equal(routingKeyFor(order), "order.created.electronics");
});

test("accepts negative integer quantities for inventory rejection and DLX handling", () => {
  const order = createOrder({ category: "clothing", quantity: -1 });
  assert.equal(order.quantity, -1);
});

test("rejects unknown categories and non-integer quantities", () => {
  assert.throws(
    () => createOrder({ category: "toys", quantity: 1 }),
    /category must be electronics or clothing/
  );
  assert.throws(
    () => createOrder({ category: "electronics", quantity: 1.5 }),
    /quantity must be an integer/
  );
});

test("parses a published order event and rejects malformed events", () => {
  const order = createOrder({ category: "electronics", quantity: 1 });
  assert.deepEqual(
    parseOrder(Buffer.from(JSON.stringify(order))),
    order
  );
  assert.throws(() => parseOrder(Buffer.from("{}")), /valid order event/);
});

test("idempotency guard recognizes an already processed order id", () => {
  const guard = new IdempotencyGuard();
  assert.equal(guard.has("order-1"), false);
  guard.markProcessed("order-1");
  assert.equal(guard.has("order-1"), true);
});

test("inventory rejects negative quantities without requeueing", () => {
  const calls = [];
  const channel = {
    reject: (...args) => calls.push(["reject", ...args]),
    ack: (...args) => calls.push(["ack", ...args]),
    nack: (...args) => calls.push(["nack", ...args])
  };
  const message = {
    content: Buffer.from(JSON.stringify(
      createOrder({ category: "clothing", quantity: -2, orderId: "invalid-1" })
    ))
  };

  createHandler("inventory", channel)(message);

  assert.deepEqual(calls, [["reject", message, false]]);
});

test("successful inventory processing acknowledges only after processing", () => {
  const calls = [];
  const channel = {
    reject: (...args) => calls.push(["reject", ...args]),
    ack: (...args) => calls.push(["ack", ...args]),
    nack: (...args) => calls.push(["nack", ...args])
  };
  const message = {
    content: Buffer.from(JSON.stringify(
      createOrder({ category: "clothing", quantity: 1, orderId: "valid-1" })
    ))
  };

  createHandler("inventory", channel)(message);
  createHandler("inventory", channel)(message);

  assert.deepEqual(calls, [["ack", message], ["ack", message]]);
});

test("topology binds inventory wildcard and electronics-only analytics routes", async () => {
  const bindings = [];
  const channel = {
    assertExchange: async () => {},
    assertQueue: async () => {},
    bindQueue: async (...args) => bindings.push(args)
  };

  await assertTopology(channel);

  assert.ok(bindings.some(([queue, exchange, key]) =>
    queue === "inventory.orders" &&
    exchange === "orders_exchange" &&
    key === "order.created.*"
  ));
  assert.ok(bindings.some(([queue, exchange, key]) =>
    queue === "analytics.electronics.orders" &&
    exchange === "orders_exchange" &&
    key === "order.created.electronics"
  ));
  assert.ok(bindings.some(([queue, exchange, key]) =>
    queue === "orders.invalid.dlq" &&
    exchange === "orders_dlx" &&
    key === "order.invalid"
  ));
});
