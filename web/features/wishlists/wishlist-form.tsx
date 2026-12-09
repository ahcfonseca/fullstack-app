'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Select } from '@/components/ui/select';
import { Feedback } from '@/components/ui/feedback';
import { wishlistAction } from './wishlist.action';
import styles from '@/features/account/account.module.css';
type Props = { operation: 'create' | 'delete' | 'add' | 'remove'; id?: number; productId?: number; products?: { id: number; name: string }[] };
export function WishlistForm({ operation, id, productId, products = [] }: Props) {
    const [state, action, pending] = useActionState(wishlistAction, {});
    const labels = { create: 'Create wishlist', delete: 'Delete wishlist', add: 'Save product', remove: 'Remove product' };
    return <form action={action} className={styles.form}>
        <input type="hidden" name="operation" value={operation} />
        {id && <input type="hidden" name="id" value={id} />}
        {productId && <input type="hidden" name="productId" value={productId} />}
        {operation === 'create' && <TextField label="Wishlist name" name="name" required maxLength={80} />}
        {operation === 'add' && <Select label="Product" name="productId" required disabled={!products.length}>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
        </Select>}
        {state.error && <Feedback tone="error">{state.error}</Feedback>}
        {state.success && <Feedback tone="success">{state.success}</Feedback>}
        <Button type="submit" variant="secondary" disabled={pending || (operation === 'add' && !products.length)}>{pending ? 'Saving...' : labels[operation]}</Button>
    </form>;
}
