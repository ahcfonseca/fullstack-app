import type { Pool } from 'pg';
import {
  adjustProductStock as updateProductStock,
  createProduct as insertProduct,
  type CreateProductInput,
} from './products.repository.js';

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

export async function createProduct(db: Pool, input: CreateProductInput) {
  try {
    return await insertProduct(db, input);
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw new DuplicateProductSku();
    }

    throw error;
  }
}

export async function adjustProductStock(
  db: Pool,
  productId: number,
  adjustment: number,
) {
  const product = await updateProductStock(db, productId, adjustment);

  if (!product) {
    throw new StockAdjustmentRejected();
  }

  return product;
}
