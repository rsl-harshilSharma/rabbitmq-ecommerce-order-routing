const express = require("express");

const { EXCHANGE } = require("./constants");
const { createOrder, routingKeyFor } = require("./order");
const { connectRabbit } = require("./rabbit");
const { assertTopology } = require("./topology");

async function startApi() {
  const connection = await connectRabbit();
  const channel = await connection.createConfirmChannel();
  await assertTopology(channel);

  const app = express();
  app.use(express.json({ limit: "16kb" }));
  app.use(express.static("public"));

  app.post("/api/orders", async (request, response) => {
    let order;
    try {
      order = createOrder({
        category: request.body?.category,
        quantity: request.body?.quantity,
        orderId: request.body?.order_id
      });
    } catch (error) {
      response.status(400).json({ error: error.message });
      return;
    }

    try {
      await new Promise((resolve, reject) => {
        channel.publish(
          EXCHANGE,
          routingKeyFor(order),
          Buffer.from(JSON.stringify(order)),
          {
            contentType: "application/json",
            deliveryMode: 2,
            messageId: order.order_id,
            timestamp: Math.floor(Date.now() / 1000)
          },
          (error) => (error ? reject(error) : resolve())
        );
      });
      response.status(202).json({
        message: "Order accepted for asynchronous processing",
        order
      });
    } catch (error) {
      console.error("Order publish failed:", error);
      response.status(503).json({ error: "Order broker is unavailable" });
    }
  });

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Order API listening on port ${port}`);
  });

  const shutdown = async () => {
    server.close();
    await channel.close();
    await connection.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startApi().catch((error) => {
  console.error("Failed to start order API:", error);
  process.exitCode = 1;
});
