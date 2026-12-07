'use client';
import { useActionState, useId } from 'react';
import { Button } from '@/components/ui/button';
import { wishlistAction } from './wishlist.action';
import styles from '@/features/account/account.module.css';
type Props = { operation: 'create' | 'delete' | 'add' | 'remove'; id?: number; productId?: number; products?: { id: number; name: string }[] };
export function WishlistForm({ operation, id, productId, products = [] }: Props) {
    const [state, action, pending] = useActionState(wishlistAction, {});
    const productFieldId = useId();
    const labels = { create: 'Create wishlist', delete: 'Delete wishlist', add: 'Save product', remove: 'Remove product' };
    return <form action={action} className={styles.form}>
        <input type="hidden" name="operation" value={operation} />
        {id && <input type="hidden" name="id" value={id} />}
        {productId && <input type="hidden" name="productId" value={productId} />}
        {operation === 'create' && <label>Wishlist name<input name="name" required maxLength={80} /></label>}
        {operation === 'add' && <><label htmlFor={productFieldId}>Product</label><select id={productFieldId} name="productId" required>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
        </select></>}
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state.success && <p role="status">{state.success}</p>}
        <Button type="submit" variant="secondary" disabled={pending || (operation === 'add' && !products.length)}>{pending ? 'Saving...' : labels[operation]}</Button>
    </form>;
}
