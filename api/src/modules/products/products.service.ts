import type { Pool } from 'pg';
import {
  adjustProductStock as updateProductStock,
  createProduct as insertProduct,
} from './products.repository.js';
import type { CreateProductInput } from './products.types.js';
import { DuplicateProductSku, StockAdjustmentRejected } from './products.errors.js';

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
