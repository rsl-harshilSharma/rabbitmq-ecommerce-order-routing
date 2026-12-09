const { randomUUID } = require("node:crypto");

const ORDER_CATEGORIES = new Set(["electronics", "clothing"]);

function createOrder({ category, quantity, orderId }) {
  if (!ORDER_CATEGORIES.has(category)) {
    throw new TypeError("category must be electronics or clothing");
  }
  if (!Number.isInteger(quantity)) {
    throw new TypeError("quantity must be an integer");
  }
  if (orderId !== undefined && (typeof orderId !== "string" || !orderId.trim())) {
    throw new TypeError("order_id must be a non-empty string when provided");
  }

  return {
    order_id: orderId?.trim() || randomUUID(),
    category,
    quantity,
    order_time: new Date().toISOString(),
    order_status: "PLACED"
  };
}

function routingKeyFor(order) {
  return `order.created.${order.category}`;
}

function parseOrder(content) {
  const order = JSON.parse(content.toString("utf8"));
  if (
    order === null ||
    typeof order !== "object" ||
    typeof order.order_id !== "string" ||
    typeof order.category !== "string" ||
    !Number.isInteger(order.quantity)
  ) {
    throw new TypeError("message does not contain a valid order event");
  }
  return order;
}

module.exports = { createOrder, parseOrder, routingKeyFor };
