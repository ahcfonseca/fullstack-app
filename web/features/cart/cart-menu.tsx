'use client';

import underline from "@/styles/underline.module.css";
import { Button, ButtonLink } from '@/components/ui/button';
import { useId } from 'react';
import { CartContent } from './cart-content';
import styles from './cart-menu.module.css';
import { useCart } from './cart-provider';

export function CartMenu() {
    const popupId = useId();
    const titleId = useId();
    const { items, checkoutLocked } = useCart();

    const itemCount = items.reduce(
        (total, item) => total + item.quantity,
        0,
    );

    return (
        <>
            <button
                type="button"
                className={styles.trigger}
                popoverTarget={popupId}
                aria-haspopup="dialog"
                aria-label={`Shopping bag, ${itemCount} items`}
            >
                <svg viewBox="0 0 24 24" aria-hidden="true" data-shopping-bag-icon>
                    <path d="M5 7h14l1 14H4L5 7Z" />
                    <path d="M9 8V5a3 3 0 0 1 6 0v3" />
                </svg>
                <span className={styles.label + " " + underline.animatedUnderline}>Bag ({itemCount})</span>
            </button>

            <div
                id={popupId}
                popover="auto"
                role="dialog"
                aria-labelledby={titleId}
                className={styles.popup}
            >
                <div className={styles.heading}>
                    <h2 id={titleId} className={styles.title}>Your bag</h2>

                    <Button
                        variant="secondary"
                        popoverTarget={popupId}
                        popoverTargetAction="hide"
                        aria-label="Close shopping bag"
                    >
                        Close
                    </Button>
                </div>

                <CartContent />
                {items.length > 0 && !checkoutLocked && (
                    <ButtonLink href="/checkout" className={styles.checkout}>
                        Go to checkout
                    </ButtonLink>
                )}
            </div>
        </>
    );
}
