const amqp = require("amqplib");

const AMQP_URL = process.env.AMQP_URL || "amqp://app:app-password@localhost:5672";

async function connectRabbit() {
  return amqp.connect(AMQP_URL);
}

module.exports = { connectRabbit };
