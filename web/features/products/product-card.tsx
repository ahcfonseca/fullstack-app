'use client';

import { Button } from "@/components/ui/button";
import { useCart } from '@/features/cart/cart-provider';
import { useAddToBagAnimation } from '@/features/cart/use-add-to-bag-animation';
import Image from "next/image";
import { useState } from "react";
import type { Product } from "./product";
import styles from "./product-card.module.css";



const priceFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function ProductCard({ product: root }: { product: Product }) {
  const { items, addItem, checkoutLocked } = useCart();
  const { imageRef, animateAddToBag } = useAddToBagAnimation();
  const [selectedId, setSelectedId] = useState<number>();
  const variants = root.variants;
  const selected = variants?.find(variant => variant.id === selectedId) ?? variants?.[0];
  const product = selected ? { ...root, ...selected, variants: undefined } : root;

  const quantityInCart = items.find(
    (item) => item.product.id === product.id,
  )?.quantity ?? 0;

  const quantityLimit = Math.min(product.stock, 100);

  return (
    <article className={styles.card} aria-labelledby={root.id + "-name"}>
      <div className={styles.visual}>
        {product.imageUrl ? <Image
          ref={imageRef}
          src={product.imageUrl}
          alt={product.colorName ? product.name + " in " + product.colorName : product.name}
          fill
          sizes="(max-width: 600px) 45vw, (max-width: 1024px) 44vw, (max-width: 1440px) 23vw, 313px"
          className={styles.image}
        /> : <span className={styles.placeholder}>Image unavailable</span>}
        {selectedId && (
          <span key={selectedId} className={styles.lightSweep} aria-hidden="true" />
        )}
      </div>
      <div className={styles.details}>
        <div className={styles.heading}>
          <h3 id={root.id + "-name"}>{product.name}</h3>
          <p>{priceFormatter.format(product.priceCents / 100)}</p>
        </div>
        <p className={styles.description}>{product.description}</p>
      </div>
      <div className={styles.actions}>
        {variants && variants.length > 0 && (
          <div className={styles.colors} role="group" aria-label={`Preview ${product.name} colors`}>
            {variants.map((finish) => (
              <button
                key={finish.colorName}
                type="button"
                aria-label={finish.colorName}
                title={finish.colorName}
                aria-pressed={finish.id === selected?.id}
                onClick={() => { if (finish.id !== selected?.id) setSelectedId(finish.id); }}
              >
                <span style={{ backgroundColor: finish.colorHex }} />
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
