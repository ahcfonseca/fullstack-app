'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import type { AdminProduct } from './products.schema';
import { saveProductAction, adjustStockAction } from './products.action';
import styles from '@/features/account/account.module.css';
export function ProductForm({ product }: { product?: AdminProduct }) {
    const [state, action, pending] = useActionState(saveProductAction, {});
    return <form action={action} className={styles.form}>
        {product && <input name="id" type="hidden" value={product.id} />}
        <label>SKU<input name="sku" defaultValue={product?.sku} required /></label>
        <label>Product name<input name="name" defaultValue={product?.name} required /></label>
        <label>Description<textarea name="description" defaultValue={product?.description ?? ''} maxLength={500} /></label>
        <label>Category<select name="category" defaultValue={product?.category ?? 'other'}>
            <option value="other">Other</option><option value="phones">Phones</option><option value="audio">Audio</option><option value="wearables">Wearables</option>
        </select></label>
        <label>Price in cents<input name="priceCents" type="number" min={1} max={2147483647} step={1} defaultValue={product?.priceCents} required /></label>
        {product ? <input type="hidden" name="stock" value={product.stock} /> : <label>Initial stock<input name="stock" type="number" min={0} max={2147483647} step={1} defaultValue={0} required /></label>}
        <label>Image path<input name="imageUrl" defaultValue={product?.imageUrl ?? ''} placeholder="/images/product.png" maxLength={2048} /></label>
        {product && <label>Active<input type="checkbox" name="active" defaultChecked={product.active} /></label>}
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state.success && <p role="status">{state.success}</p>}
        <Button type="submit" disabled={pending}>{pending ? 'Saving...' : product ? 'Save product' : 'Create product'}</Button>
    </form>;
}
export function StockForm({ productId }: { productId: number }) {
    const [state, action, pending] = useActionState(adjustStockAction, {});
    return <form action={action} className={styles.form}>
        <input type="hidden" name="id" value={productId} />
        <label>Stock adjustment<input name="adjustment" type="number" step={1} min={-2147483647} max={2147483647} required /></label>
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state.success && <p role="status">{state.success}</p>}
        <Button type="submit" variant="secondary" disabled={pending}>Adjust stock</Button>
    </form>;
}
