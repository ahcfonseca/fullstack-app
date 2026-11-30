"use client";

import { useId } from "react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import styles from "./category-bar.module.css";
import type { CategoryId } from "./storefront-products";

const categories = [
  { id: "all", label: "All tech" },
  { id: "phones", label: "Phones" },
  { id: "audio", label: "Audio" },
  { id: "wearables", label: "Wearables" },
] as const;

type CategoryBarProps = {
  selectedCategory: CategoryId;
  onCategoryChange: (category: CategoryId) => void;
};

export function CategoryBar({ selectedCategory, onCategoryChange }: CategoryBarProps) {
  const labelId = useId();

  return (
    <section id="products" className={styles.section} aria-labelledby={labelId}>
      <Container className={styles.content}>
        <h2 id={labelId} className={styles.label}>YOUR WORLD. UPGRADED.</h2>
        <div className={styles.categories} role="group" aria-labelledby={labelId}>
          {categories.map((category) => (
            <Button
              key={category.id}
              variant={selectedCategory === category.id ? "primary" : "secondary"}
              aria-pressed={selectedCategory === category.id}
              className={styles.category}
              onClick={() => onCategoryChange(category.id)}
            >
              {category.label}
            </Button>
          ))}
        </div>
      </Container>
    </section>
  );
}
