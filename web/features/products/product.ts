import type { z } from 'zod';
import type { productSchema, productsResponseSchema } from './product.schema';

export type Product = z.infer<typeof productSchema>;

export type ProductCategory = Product['category'];

export type ProductsResponse = z.infer<typeof productsResponseSchema>;
