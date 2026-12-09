const {
  ANALYTICS_QUEUE,
  DEAD_LETTER_EXCHANGE,
  DEAD_LETTER_QUEUE,
  DEAD_LETTER_ROUTING_KEY,
  EXCHANGE,
  EXCHANGE_TYPE,
  INVENTORY_QUEUE
} = require("./constants");

async function assertTopology(channel) {
  await channel.assertExchange(EXCHANGE, EXCHANGE_TYPE, { durable: true });
  await channel.assertExchange(DEAD_LETTER_EXCHANGE, "topic", { durable: true });

  await channel.assertQueue(INVENTORY_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": DEAD_LETTER_EXCHANGE,
      "x-dead-letter-routing-key": DEAD_LETTER_ROUTING_KEY
    }
  });
  await channel.bindQueue(INVENTORY_QUEUE, EXCHANGE, "order.created.*");

  await channel.assertQueue(ANALYTICS_QUEUE, { durable: true });
  await channel.bindQueue(
    ANALYTICS_QUEUE,
    EXCHANGE,
    "order.created.electronics"
  );

  await channel.assertQueue(DEAD_LETTER_QUEUE, { durable: true });
  await channel.bindQueue(
    DEAD_LETTER_QUEUE,
    DEAD_LETTER_EXCHANGE,
    DEAD_LETTER_ROUTING_KEY
  );
}

module.exports = { assertTopology };
