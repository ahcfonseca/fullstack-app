import 'server-only';

import { productsResponseSchema } from '@/features/products/product.schema';
import type { ProductsResponse } from '@/features/products/product';
import { createApiHeaders } from './headers';

export async function getProducts(): Promise<ProductsResponse> {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const response = await fetch(
        new URL('/products', apiUrl),
        {
            headers: createApiHeaders(),
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
        },
    );

    if (!response.ok) {
        throw new Error('Failed to load products.');
    }

    const data: unknown = await response.json();

    return productsResponseSchema.parse(data);
}
