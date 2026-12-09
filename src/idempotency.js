class IdempotencyGuard {
  #processedOrderIds = new Set();

  has(orderId) {
    return this.#processedOrderIds.has(orderId);
  }

  markProcessed(orderId) {
    this.#processedOrderIds.add(orderId);
  }
}

module.exports = { IdempotencyGuard };
