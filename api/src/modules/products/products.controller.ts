import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { listProducts } from './products.repository.js';
import {
  parseProductListQuery,
  productDetailsSchema,
  productIdSchema,
  productIdentitySchema,
  productInventorySchema,
  stockAdjustmentSchema,
} from './products.schema.js';
import {
  adjustProductStock,
  createProduct,
} from './products.service.js';
import { DuplicateProductSku, StockAdjustmentRejected } from './products.errors.js';

export function createProductsController(db: Pool) {
  const list: RequestHandler = async (request, response) => {
    const parsed = parseProductListQuery(request.query);

    if (!parsed.success) {
      response.status(400).json({ error: parsed.error });
      return;
    }

    const items = await listProducts(db, parsed.data);
    response.json({ items });
  };

  const create: RequestHandler = async (request, response) => {
    const identity = productIdentitySchema.safeParse(request.body);

    if (!identity.success) {
      response.status(400).json({
        error: 'sku and name must be non-empty strings.',
      });
      return;
    }

    const inventory = productInventorySchema.safeParse(request.body);

    if (!inventory.success) {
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
    const { sku, name, parentSku, colorName, colorHex } = identity.data;
    if (Boolean(colorName) !== Boolean(colorHex) || (parentSku && !colorName)) {
      response.status(400).json({ error: 'Provide a color name and hex value for the variant.' });
      return;
    }
    const { priceCents, stock } = inventory.data;

    try {
      const product = await createProduct(db, {
        parentSku, colorName, colorHex,
        sku: sku.trim(),
        name: name.trim(),
        priceCents,
        stock,
        description,
        category,
        imageUrl,
      });

      if (!product) {
        response.status(400).json({ error: 'Use a main SKU with an existing color.' });
        return;
      }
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
    const parsedId = productIdSchema.safeParse(request.params.id);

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
