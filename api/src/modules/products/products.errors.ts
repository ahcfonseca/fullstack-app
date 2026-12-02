export class DuplicateProductSku extends Error {
  constructor() {
    super('A product with this SKU already exists.');
    this.name = 'DuplicateProductSku';
  }
}

export class StockAdjustmentRejected extends Error {
  constructor() {
    super('Product not found or stock adjustment exceeds allowed limits.');
    this.name = 'StockAdjustmentRejected';
  }
}
