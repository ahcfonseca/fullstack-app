import { z } from 'zod';

const id = z.number().int().min(1).max(2147483647);
const quantity = z.number().int().min(1).max(100);

// Old clients send productId. Both identifiers address a single sellable SKU.
export const skuItemSchema = z.union([
  z.object({ variantId: id, productId: z.never().optional(), quantity })
    .transform(item => ({ productId: item.variantId, quantity: item.quantity })),
  z.object({ productId: id, variantId: z.never().optional(), quantity }),
]);
