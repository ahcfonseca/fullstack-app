'use client';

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
        removeItem,
        updateQuantity,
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
                        <h3 className={styles.name}>{product.name}</h3>

                        <p>
                            {priceFormatter.format(
                                product.priceCents * quantity / 100,
                            )}
                        </p>

                        <div className={styles.controls}>
                            <Button
                                variant="secondary"
                                disabled={checkoutLocked || quantity <= 1}
                                aria-label={`Decrease quantity of ${product.name}`}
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
                                aria-label={`Increase quantity of ${product.name}`}
                                onClick={() => updateQuantity(product.id, quantity + 1)}
                            >
                                +
                            </Button>
                        </div>

                        <Button
                            variant="secondary"
                            aria-label={`Remove ${product.name} from bag`}
                            onClick={() => removeItem(product.id)}
                            disabled={checkoutLocked}
                        >
                            Remove
                        </Button>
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
