'use client';

import Image from 'next/image';
import { Button } from '@/components/ui/button';
import styles from './cart-content.module.css';
import { useCart } from './cart-provider';

const priceFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});

export function CartContent() {
    const {
        items,
        updateQuantity,
        removeItem,
        checkoutLocked,
        persistenceStatus,
    } = useCart();

    const subtotalCents = items.reduce(
        (total, item) =>
            total + item.product.priceCents * item.quantity,
        0,
    );

    if (items.length === 0) {
        return <p className={styles.empty}>Your bag is empty.</p>;
    }

    return (
        <div className={styles.content}>
            {persistenceStatus === 'saving' && <p role="status">Saving your bag...</p>}
            {persistenceStatus === 'saved' && <p role="status">Bag saved to your account.</p>}
            {persistenceStatus === 'error' && <p role="alert">Unable to sync your bag. Your changes are available in this tab.</p>}
            <ul className={styles.list}>
                {items.map(({ product, quantity }) => (
                    <li key={product.id} className={styles.item}>
                        <div className={styles.summary}>
                            {product.imageUrl && <Image className={styles.thumbnail} src={product.imageUrl} alt="" width={88} height={88} />}
                            <div>
                                <h3 className={styles.name}>{product.name}</h3>
                                {product.colorName && (
                                    <p className={styles.color}>
                                        <span style={{ backgroundColor: product.colorHex }} />
                                        {product.colorName}
                                    </p>
                                )}
                                <p className={styles.price}>{priceFormatter.format(product.priceCents * quantity / 100)}</p>
                            </div>
                        </div>

                        <div className={styles.controls}>
                            <Button
                                variant="secondary"
                                disabled={checkoutLocked || quantity <= 1}
                                aria-label={`Decrease quantity of ${product.name}${product.colorName ? " in " + product.colorName : ""}`}
                                onClick={() => updateQuantity(product.id, quantity - 1)}
                            >
                                −
                            </Button>

                            <span className={styles.quantity} aria-live="polite">{quantity}</span>

                            <Button
                                variant="secondary"
                                disabled={
                                    checkoutLocked ||
                                    quantity >= Math.min(product.stock, 100)
                                }
                                aria-label={`Increase quantity of ${product.name}${product.colorName ? " in " + product.colorName : ""}`}
                                onClick={() => updateQuantity(product.id, quantity + 1)}
                            >
                                +
                            </Button>

                            <button
                                type="button"
                                className={styles.remove}
                                title="Remove from bag"
                                aria-label={`Remove ${product.name}${product.colorName ? " in " + product.colorName : ""} from bag`}
                                onClick={() => removeItem(product.id)}
                                disabled={checkoutLocked}
                            >
                                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
                                    stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7" />
                                </svg>
                            </button>
                        </div>
                    </li>
                ))}
            </ul>

            <p className={styles.subtotal}>
                Subtotal: {priceFormatter.format(subtotalCents / 100)}
            </p>

            <p className={styles.note}>Final prices and availability are confirmed at checkout.</p>
        </div>
    );
}
