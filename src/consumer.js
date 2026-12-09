const {
  ANALYTICS_QUEUE,
  DEAD_LETTER_QUEUE,
  INVENTORY_QUEUE
} = require("./constants");
const { IdempotencyGuard } = require("./idempotency");
const { parseOrder } = require("./order");
const { connectRabbit } = require("./rabbit");
const { assertTopology } = require("./topology");

const SERVICE_CONFIG = {
  inventory: { queue: INVENTORY_QUEUE, prefetch: 1 },
  analytics: { queue: ANALYTICS_QUEUE, prefetch: 1 },
  errors: { queue: DEAD_LETTER_QUEUE, prefetch: 1 }
};

const processedOrders = new IdempotencyGuard();

function createHandler(service, channel) {
  return (message) => {
    if (message === null) {
      console.log(`${service}: consumer cancelled by broker`);
      return;
    }

    let order;
    try {
      order = parseOrder(message.content);
    } catch (error) {
      console.error(`${service}: rejecting malformed message: ${error.message}`);
      channel.reject(message, false);
      return;
    }

    if (service === "inventory" && order.quantity < 0) {
      console.warn(
        `Inventory Service: Rejecting invalid order ${order.order_id} (quantity ${order.quantity})`
      );
      channel.reject(message, false);
      return;
    }

    if (processedOrders.has(order.order_id)) {
      console.log(`${service}: duplicate order ${order.order_id}; skipping`);
      channel.ack(message);
      return;
    }

    try {
      if (service === "inventory") {
        console.log(
          `Inventory Service: Reserved inventory for order ${order.order_id} (quantity ${order.quantity})`
        );
      } else if (service === "analytics") {
        console.log(
          `Analytics Service: Recording high-value electronics sale for order ${order.order_id}`
        );
      } else {
        console.error(
          `Error Logger: Invalid order ${order.order_id} routed to DLX`
        );
      }

      processedOrders.markProcessed(order.order_id);
      channel.ack(message);
    } catch (error) {
      console.error(`${service}: processing failed; message will be requeued`, error);
      channel.nack(message, false, true);
    }
  };
}

async function startConsumer(service) {
  const config = SERVICE_CONFIG[service];
  if (!config) {
    throw new Error(`Unknown consumer service: ${service}`);
  }

  const connection = await connectRabbit();
  const channel = await connection.createChannel();
  await assertTopology(channel);
  await channel.prefetch(config.prefetch);
  await channel.consume(config.queue, createHandler(service, channel), {
    noAck: false
  });
  console.log(
    `${service} consuming ${config.queue} with manual acknowledgments and prefetch=${config.prefetch}`
  );

  const shutdown = async () => {
    await channel.close();
    await connection.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (require.main === module) {
  const service = process.argv[2];
  startConsumer(service).catch((error) => {
    console.error(`Failed to start ${service} consumer:`, error);
    process.exitCode = 1;
  });
}

module.exports = { createHandler, startConsumer };
