"use client";

import underline from "@/styles/underline.module.css";
import { useCatalogCategory } from "./catalog-category";
import { Container } from "@/components/layout/container";
import { CategoryBar } from "./category-bar";
import { ProductCard } from "./product-card";
import type { Product } from "./product";
import styles from "./product-catalog.module.css";

export function ProductCatalog({ products: allProducts }: { products: Product[] }) {
  const { selectedCategory, setSelectedCategory } = useCatalogCategory();
  const products = allProducts.filter(
    (product) => selectedCategory === "all" || product.category === selectedCategory,
  );

  return (
    <>
      <CategoryBar selectedCategory={selectedCategory} onCategoryChange={setSelectedCategory} />
      <section className={styles.section} aria-labelledby="products-title">
        <Container>
          <div className={styles.heading}>
            <div>
              <p className={styles.eyebrow}>THE GOOD STUFF</p>
              <h2 id="products-title">Objects of everyday joy.</h2>
            </div>
            <button className={styles.explore + " " + underline.animatedUnderline} type="button" onClick={() => setSelectedCategory("all")}>
              Explore all products
            </button>
          </div>
          <p role="status" className={styles.srOnly}>
            {products.length} products shown.
          </p>
          <div className={styles.grid}>
            {products.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
          {products.length === 0 && <p className={styles.empty}>No products found.</p>}
        </Container>
      </section>
    </>
  );
}
