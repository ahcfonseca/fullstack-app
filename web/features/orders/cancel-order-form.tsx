'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { cancelOrderAction, type CancelOrderState } from './cancel-order.action';
import styles from './cancel-order-form.module.css';

const initialState: CancelOrderState = {};

export function CancelOrderForm({ orderId }: { orderId: number }) {
    const [confirming, setConfirming] = useState(false);
    const [state, formAction, pending] = useActionState(cancelOrderAction, initialState);
    if (!confirming) {
        return <div className={styles.panel}>
            <Button variant="secondary" onClick={() => setConfirming(true)}>
                Cancel order
            </Button>
        </div>;
    }
    return (
        <form action={formAction} className={styles.panel} aria-label="Cancel order">
            <input type="hidden" name="orderId" value={orderId} />
            <p>Cancel this order? Its items will be returned to stock. This cannot be undone.</p>
            {state.error && <Feedback tone="error">{state.error}</Feedback>}
            <div className={styles.actions}>
                <Button type="submit" disabled={pending}>
                    {pending ? 'Cancelling...' : 'Confirm cancellation'}
                </Button>
                <Button variant="secondary" disabled={pending} onClick={() => setConfirming(false)}>
                    Keep order
                </Button>
            </div>
        </form>
    );
}
