import { getProducts } from '@/lib/api/product';
import { ProductCatalog } from './product-catalog';
import { Container } from '@/components/layout/container';
import { connection } from 'next/server';

export async function ProductCatalogSection() {
    await connection();

    let items;

    try {
        const result = await getProducts();
        items = result.items;
    } catch (error) {
        console.error('Failed to load the product catalog.', error);

        return (
            <Container>
                <p role="alert">
                    Products are temporarily unavailable. Please try again later.
                </p>
            </Container>
        );
    }

    return <ProductCatalog products={items} />;
}
