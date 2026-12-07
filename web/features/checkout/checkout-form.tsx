'use client';

import { Button } from '@/components/ui/button';
import { useCart } from '@/features/cart/cart-provider';
import { useActionState } from 'react';
import styles from './checkout-form.module.css';
import {
    checkoutAction,
    type CheckoutState,
} from './checkout.action';

const initialState: CheckoutState = {
    status: 'idle',
};

const priceFormatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
});

export function CheckoutForm() {
    const {
        items,
        checkoutLocked,
        clearCart,
        setCheckoutLocked,
        getCheckoutKey,
        flushCart,
    } = useCart();

    async function handleCheckout(
        previousState: CheckoutState,
        formData: FormData,
    ): Promise<CheckoutState> {
        if (
            previousState.status === 'created' ||
            previousState.status === 'conflict'
        ) {
            return previousState;
        }

        setCheckoutLocked(true);

        try {
            await flushCart();
            formData.set('idempotencyKey', getCheckoutKey());

            const result = await checkoutAction(previousState, formData);

            if (
                previousState.status === 'uncertain' &&
                result.status === 'error'
            ) {
                return {
                    status: 'uncertain',
                    error: result.error,
                };
            }

            if (result.status === 'created') {
                clearCart();
            }

            if (
                result.status !== 'uncertain' &&
                result.status !== 'conflict'
            ) {
                setCheckoutLocked(false);
            }

            return result;
        } catch {
            return {
                status: 'uncertain',
                error: 'We could not confirm your order. Use "Retry same order" to retry without creating a duplicate.',
            };
        }
    }

    const [state, formAction, pending] = useActionState(
        handleCheckout,
        initialState,
    );

    const payload = items.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
    }));

    if (state.status === 'created' && state.order) {
        return (
            <div role="status" className={styles.confirmation}>
                <h3>Order confirmed.</h3>
                <p className={styles.orderNumber}>Order #{state.order.id}</p>
                <p className={styles.total}>
                    Total: {priceFormatter.format(state.order.totalCents / 100)}
                </p>
            </div>
        );
    }

    return (
        <form action={formAction} className={styles.form} aria-busy={pending}>
            <input
                type="hidden"
                name="items"
                value={JSON.stringify(payload)}
            />

            {state.error && (
                <p role="alert" className={styles.error}>{state.error}</p>
            )}

            {items.length === 0 && !state.error && (
                <p className={styles.notice}>Add products to your bag to place an order.</p>
            )}

            {items.length > 20 && (
                <p role="alert" className={styles.error}>Your bag can contain up to 20 distinct products per order.</p>
            )}

            {checkoutLocked && !pending && !state.error && (
                <p role="alert" className={styles.error}>Checkout is locked while the previous order status is being checked. Do not submit another order.</p>
            )}

            <Button
                type="submit"
                className={styles.submit}
                disabled={
                    pending ||
                    items.length === 0 ||
                    items.length > 20 ||
                    state.status === 'conflict' ||
                    (checkoutLocked && state.status !== 'uncertain')
                }
            >
                {pending
                    ? 'Processing order...'
                    : state.status === 'uncertain'
                        ? 'Retry same order'
                        : 'Place order'}
            </Button>
        </form>
    );
}
