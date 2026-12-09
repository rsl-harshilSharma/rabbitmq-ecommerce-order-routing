# RabbitMQ E-Commerce Order Processing

A small Express order API and browser form publish order events to a RabbitMQ **topic exchange**. Inventory and Analytics consume independently using different routing bindings; rejected invalid inventory orders are dead-lettered to the Error Logger. Consumers use manual acknowledgments, prefetch one message at a time, and an in-memory order-ID set to avoid processing duplicate deliveries during a process lifetime.

## Requirements

- Docker Desktop and Docker Compose v2
- Node.js 20+ and npm (only needed to run tests outside containers)

## Start the application

From the project directory:

```bash
docker compose up --build -d
docker compose ps
```

Wait for `rabbitmq` to report healthy. The API and all three workers start automatically.

- Order form and API: `http://localhost:3000`
- RabbitMQ Management UI: `http://localhost:15672` (local demo credentials: `app` / `app-password`)
- AMQP port: `5672`

The application declares its exchanges, durable queues, and bindings when it starts:

- `orders_exchange` — durable topic exchange
- `inventory.orders` — bound with `order.created.*`
- `analytics.electronics.orders` — bound with `order.created.electronics`
- `orders_dlx` — topic dead-letter exchange
- `orders.invalid.dlq` — Error Logger queue, bound to `order.invalid`

## Place orders

Use the browser form at `http://localhost:3000`, or call the API:

```bash
curl -i http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"category":"electronics","quantity":2}'
```

```bash
curl -i http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"category":"clothing","quantity":1}'
```

The API responds `202 Accepted` after RabbitMQ confirms publication. The message routing key is `order.created.<category>`, and its AMQP `messageId` property matches the event's unique `order_id`. An optional `order_id` can be provided to demonstrate duplicate delivery handling:

```bash
curl -i http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"order_id":"demo-order-001","category":"electronics","quantity":1}'
```

Send that same request again to see the in-memory idempotency guard skip duplicate processing. Use a fresh ID for each new order.

Negative integer quantities are intentionally accepted by the API so Inventory can demonstrate broker dead-lettering:

```bash
curl -i http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"category":"clothing","quantity":-1}'
```

Inventory rejects this message without requeueing; RabbitMQ routes it to `orders_dlx`, where Error Logger prints the invalid order ID.

## Observe routing and worker behavior

```bash
docker compose logs -f api inventory analytics error-logger
```

Electronics orders reach Inventory and Analytics. Clothing orders match the Inventory wildcard binding only. Each consumer uses a different queue. Manual acknowledgments (`noAck: false`) happen only after processing, and each channel uses `prefetch(1)` for fair dispatch. The order-ID deduplication set is in memory and resets when its worker restarts; it demonstrates the concept, not durable production idempotency.

Stop and restart Inventory to see RabbitMQ retain queued orders while the worker is down:

```bash
docker compose stop inventory
# Submit an order with the browser or curl while Inventory is stopped.
docker compose start inventory
docker compose logs -f inventory
```

## Tests and shutdown

```bash
npm ci
npm test
docker compose down
```

`docker compose down -v` also removes the RabbitMQ data volume and queued messages. The included credentials are for local learning only; replace them and use secret management before any real deployment.

## Screenshot evidence

Capture these screenshots after starting the application. Save them under `screenshots/` using these filenames:

- `01-rabbitmq-running-and-topology.png` — `docker compose ps` and RabbitMQ Management UI showing the exchanges, queues, and bindings.
- `02-electronics-order-routing.png` — successful electronics API request/response plus Inventory and Analytics logs for the same order ID.
- `03-clothing-inventory-only.png` — successful clothing order and Inventory log; show no Analytics handling for that order.
- `04-invalid-order-dead-letter.png` — negative-quantity request, Inventory rejection, and Error Logger DLX message with its order ID.
- `05-idempotent-duplicate-order.png` — submit the same `order_id` twice and show the duplicate skipped by consumers.
