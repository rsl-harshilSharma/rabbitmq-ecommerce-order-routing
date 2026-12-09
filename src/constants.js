const EXCHANGE = "orders_exchange";
const EXCHANGE_TYPE = "topic";
const DEAD_LETTER_EXCHANGE = "orders_dlx";
const DEAD_LETTER_QUEUE = "orders.invalid.dlq";
const DEAD_LETTER_ROUTING_KEY = "order.invalid";
const INVENTORY_QUEUE = "inventory.orders";
const ANALYTICS_QUEUE = "analytics.electronics.orders";

module.exports = {
  ANALYTICS_QUEUE,
  DEAD_LETTER_EXCHANGE,
  DEAD_LETTER_QUEUE,
  DEAD_LETTER_ROUTING_KEY,
  EXCHANGE,
  EXCHANGE_TYPE,
  INVENTORY_QUEUE
};
