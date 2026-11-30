import type { Product, ProductCategory } from "./product";

export type CategoryId = "all" | ProductCategory;

// Temporary preview data until the page reads products from the API.
export const storefrontProducts: Product[] = [
  {
    id: 1, sku: "STUDIO-ONE", stock: 10, name: "Studio One", description: "Wireless, without limits.",
    priceCents: 24900, category: "audio",
    imageUrl: "/images/Studio%20One%20product%20image.png",
  },
  {
    id: 2, sku: "PHONE-2A", stock: 10, name: "Phone (2a)", description: "A little less ordinary.",
    priceCents: 49900, category: "phones",
    imageUrl: "/images/Phone%20%282a%29%20product%20image.png",
  },
  {
    id: 3, sku: "ARC-WATCH", stock: 10, name: "Arc Watch", description: "Find your daily rhythm.",
    priceCents: 19900, category: "wearables",
    imageUrl: "/images/Arc%20Watch%20product%20image.png",
  },
  {
    id: 4, sku: "BUDS-AIR", stock: 10, name: "Buds Air", description: "Small size. Big feeling.",
    priceCents: 12900, category: "audio",
    imageUrl: "/images/Buds%20Air%20product%20image.png",
  },
];
