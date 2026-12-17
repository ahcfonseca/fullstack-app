export type ProductCategory = 'phones' | 'audio' | 'wearables' | 'other';

export type Product = {
  id: number;
  sku: string;
  name: string;
  priceCents: number;
  stock: number;
  description: string;
  category: ProductCategory;
  imageUrl: string | null;
};

export type CreateProductInput = Omit<Product, 'id'> & { parentSku?: string; colorName?: string; colorHex?: string };
