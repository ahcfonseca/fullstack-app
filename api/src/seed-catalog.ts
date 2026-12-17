import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
}

const products = [
    {
        sku: 'STUDIO-ONE',
        name: 'Studio One',
        description: 'Wireless, without limits.',
        category: 'audio',
        priceCents: 24900,
        imageUrl: '/images/Studio%20One%20product%20image.png',
        stock: 10,
    },
    {
        sku: 'PHONE-2A',
        name: 'Phone (2a)',
        description: 'A little less ordinary.',
        category: 'phones',
        priceCents: 49900,
        imageUrl: '/images/Phone%20(2a)%20product%20image.png',
        stock: 10,
    },
    {
        sku: 'ARC-WATCH',
        name: 'Arc Watch',
        description: 'Find your daily rhythm.',
        category: 'wearables',
        priceCents: 19900,
        imageUrl: '/images/Arc%20Watch%20product%20image.png',
        stock: 10,
    },
    {
        sku: 'BUDS-AIR',
        name: 'Buds Air',
        description: 'Small size. Big feeling.',
        category: 'audio',
        priceCents: 12900,
        imageUrl: '/images/Buds%20Air%20product%20image.png',
        stock: 10,
    },
];

const db = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
});

try {
    const client = await db.connect();

    try {
        await client.query('BEGIN');
        let insertedCount = 0;

        for (const product of products) {
            const result = await client.query(
                `INSERT INTO products
                    (sku, name, description, category, price_cents, image_url, stock)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                 ON CONFLICT (sku) DO NOTHING`,
                [
                    product.sku,
                    product.name,
                    product.description,
                    product.category,
                    product.priceCents,
                    product.imageUrl,
                    product.stock,
                ],
            );

            insertedCount += result.rowCount ?? 0;
        }

        await client.query('SELECT seed_storefront_variants()');
        await client.query('COMMIT');
        console.log(`Catalog seed completed. Inserted ${insertedCount} products.`);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
} finally {
    await db.end();
}
