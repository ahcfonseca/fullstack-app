import 'server-only';

import { productsResponseSchema } from '@/features/products/product.schema';
import type { ProductsResponse } from '@/features/products/product';
import { createApiHeaders } from './headers';

export async function getProducts(query = ''): Promise<ProductsResponse> {
    const apiUrl = process.env.API_URL;

    if (!apiUrl) {
        throw new Error('API_URL is missing.');
    }

    const url = new URL('/products', apiUrl);
    if (query) { url.searchParams.set('q', query); url.searchParams.set('limit', '50'); }
    const response = await fetch(
        url,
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
