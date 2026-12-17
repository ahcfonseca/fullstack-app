"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { CategoryId } from "./storefront-products";

export const categories = [
  { id: "all", label: "All tech" },
  { id: "phones", label: "Phones" },
  { id: "audio", label: "Audio" },
  { id: "wearables", label: "Wearables" },
] as const;

const CatalogCategoryContext = createContext<{
  selectedCategory: CategoryId;
  setSelectedCategory: (category: CategoryId) => void;
} | null>(null);

export function CatalogCategoryProvider({ children }: { children: ReactNode }) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("all");
  return (
    <CatalogCategoryContext.Provider value={{ selectedCategory, setSelectedCategory }}>
      {children}
    </CatalogCategoryContext.Provider>
  );
}

export function useCatalogCategory() {
  const context = useContext(CatalogCategoryContext);
  if (!context) throw new Error("CatalogCategoryProvider is missing.");
  return context;
}
