'use client';

import { Button } from "@/components/ui/button";
import { useCart } from '@/features/cart/cart-provider';
import { useAddToBagAnimation } from '@/features/cart/use-add-to-bag-animation';
import Image from "next/image";
import { useState } from "react";
import type { Product } from "./product";
import styles from "./product-card.module.css";

const finishes = new Map([
  ["STUDIO-ONE", { name: "Sage", color: "#869681" }],
  ["PHONE-2A", { name: "Silver", color: "#d1d1ce" }],
  ["ARC-WATCH", { name: "Sand", color: "#d2bea3" }],
  ["BUDS-AIR", { name: "Ivory", color: "#ede7df" }],
]);

const alternatives = [
  { name: "Graphite", color: "#383839" },
  { name: "Green", color: "#218259" },
  { name: "Orange", color: "#f27930" },
];

const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function ProductCard({ product }: { product: Product }) {
  const { items, addItem, checkoutLocked } = useCart();
  const { imageRef, animateAddToBag } = useAddToBagAnimation();
  const [selectedColor, setSelectedColor] = useState<string>();
  const original = finishes.get(product.sku);
  const preview = original && alternatives.find(({ name }) => name === selectedColor);

  const quantityInCart = items.find(
    (item) => item.product.id === product.id,
  )?.quantity ?? 0;

  const quantityLimit = Math.min(product.stock, 100);

  return (
    <article className={styles.card} aria-labelledby={product.id + "-name"}>
      <div className={styles.visual}>
        {product.imageUrl ? <Image
          ref={imageRef}
          src={preview ? `/images/${product.sku.toLowerCase()}-${preview.name.toLowerCase()}.webp` : product.imageUrl}
          alt={preview ? `${product.name} in ${preview.name}` : product.name}
          fill
          sizes="(max-width: 600px) 45vw, (max-width: 1024px) 44vw, (max-width: 1440px) 23vw, 313px"
          className={styles.image}
        /> : <span className={styles.placeholder}>Image unavailable</span>}
        {selectedColor && (
          <span key={selectedColor} className={styles.lightSweep} aria-hidden="true" />
        )}
      </div>
      <div className={styles.details}>
        <div className={styles.heading}>
          <h3 id={product.id + "-name"}>{product.name}</h3>
          <p>{priceFormatter.format(product.priceCents / 100)}</p>
        </div>
        <p className={styles.description}>{product.description}</p>
      </div>
      <div className={styles.actions}>
        {original && product.imageUrl && (
          <div className={styles.colors} role="group" aria-label={`Preview ${product.name} colors`}>
            {[original, ...alternatives].map((finish) => (
              <button
                key={finish.name}
                type="button"
                aria-label={finish.name}
                title={finish.name}
                aria-pressed={finish.name === (preview ?? original).name}
                onClick={() => {
                  if (finish.name !== (preview ?? original).name) {
                    setSelectedColor(finish.name);
                  }
                }}
              >
                <span style={{ backgroundColor: finish.color }} />
              </button>
            ))}
          </div>
        )}
        <Button variant="secondary" className={styles.addButton} disabled={checkoutLocked || quantityInCart >= quantityLimit}
          onClick={() => {
            if (!quantityInCart && items.length >= 20) return;
            addItem(product);
            animateAddToBag();
          }} aria-label={"Add " + product.name + " to bag"}>
          {product.stock === 0 ? "Out of stock" : <>
            <span className={styles.desktopLabel}>Add to bag +</span>
            <span className={styles.mobileLabel}>+ Add</span>
          </>}
        </Button>
      </div>
    </article>
  );
}
