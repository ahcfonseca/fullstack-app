import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { listProducts } from './products.repository.js';
import { productDetailsSchema, stockAdjustmentSchema } from './products.schema.js';
import {
  adjustProductStock,
  createProduct,
  DuplicateProductSku,
  StockAdjustmentRejected,
} from './products.service.js';

export function createProductsController(db: Pool) {
  const list: RequestHandler = async (request, response) => {
    const limitText = request.query.limit ?? '20';
    const offsetText = request.query.offset ?? '0';

    const limit = Number(limitText);
    const offset = Number(offsetText);
    const q = request.query.q ?? '';

    if (typeof q !== 'string') {
      response.status(400).json({
        error: 'q must be a single string.',
      });
      return;
    }

    if (typeof limitText !== 'string' || typeof offsetText !== 'string') {
      response.status(400).json({
        error: 'limit and offset must each be a single string.',
      });
      return;
    }

    if (!/^\d+$/.test(limitText) || !/^\d+$/.test(offsetText)) {
      response.status(400).json({
        error: 'limit and offset must contain only digits.',
      });
      return;
    }

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      response.status(400).json({
        error: 'limit must be an integer between 1 and 50, and offset must be a non-negative safe integer.',
      });
      return;
    }

    const items = await listProducts(db, { limit, offset, query: q });
    response.json({ items });
  };

  const create: RequestHandler = async (request, response) => {
    const { sku, name, priceCents, stock } = request.body ?? {};

    if (
      typeof sku !== 'string' ||
      sku.trim().length === 0 ||
      typeof name !== 'string' ||
      name.trim().length === 0
    ) {
      response.status(400).json({
        error: 'sku and name must be non-empty strings.',
      });
      return;
    }

    if (
      !Number.isInteger(priceCents) ||
      priceCents <= 0 ||
      priceCents > 2147483647 ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      stock > 2147483647
    ) {
      response.status(400).json({
        error: 'priceCents must be a positive integer and stock a non-negative integer, both at most 2147483647.',
      });
      return;
    }

    const parsedDetails = productDetailsSchema.safeParse(request.body);

    if (!parsedDetails.success) {
      response.status(400).json({
        error: 'Invalid product details.',
        issues: parsedDetails.error.issues,
      });
      return;
    }

    const { description, category, imageUrl } = parsedDetails.data;

    try {
      const product = await createProduct(db, {
        sku: sku.trim(),
        name: name.trim(),
        priceCents,
        stock,
        description,
        category,
        imageUrl,
      });

      response.status(201).json(product);
    } catch (error) {
      if (error instanceof DuplicateProductSku) {
        response.status(409).json({
          error: error.message,
        });
        return;
      }

      throw error;
    }
  };

  const adjustStock: RequestHandler = async (request, response) => {
    const parsedId = z.coerce.number()
      .int()
      .min(1)
      .max(2147483647)
      .safeParse(request.params.id);

    const parsedBody = stockAdjustmentSchema.safeParse(request.body);

    if (!parsedId.success || !parsedBody.success) {
      response.status(400).json({
        error: 'Invalid product ID or stock adjustment.',
      });
      return;
    }

    try {
      const product = await adjustProductStock(
        db,
        parsedId.data,
        parsedBody.data.adjustment,
      );

      response.json(product);
    } catch (error) {
      if (error instanceof StockAdjustmentRejected) {
        response.status(409).json({
          error: error.message,
        });
        return;
      }

      throw error;
    }
  };

  return { list, create, adjustStock };
}
