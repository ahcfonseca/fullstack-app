'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Feedback } from '@/components/ui/feedback';
import type { AdminProduct } from './products.schema';
import { saveProductAction, adjustStockAction } from './products.action';
import styles from '@/features/account/account.module.css';
export function ProductForm({ product }: { product?: AdminProduct }) {
    const [state, action, pending] = useActionState(saveProductAction, {});
    return <form action={action} className={styles.form}>
        {product && <input name="id" type="hidden" value={product.id} />}
        <TextField label="SKU" name="sku" defaultValue={product?.sku} required />
        {!product && <>
            <TextField label="Main SKU (only for additional colors)" name="parentSku" />
            <TextField label="Color name (optional)" name="colorName" maxLength={40} />
            <TextField label="Color hex (optional)" name="colorHex" placeholder="#218259" />
        </>}
        <TextField label="Product name" name="name" defaultValue={product?.name} required />
        <Textarea label="Description" name="description" defaultValue={product?.description ?? ''} maxLength={500} />
        <Select label="Category" name="category" defaultValue={product?.category ?? 'other'}>
            <option value="other">Other</option><option value="phones">Phones</option><option value="audio">Audio</option><option value="wearables">Wearables</option>
        </Select>
        <TextField label="Price in cents" name="priceCents" type="number" min={1} max={2147483647} step={1} defaultValue={product?.priceCents} required />
        {product ? <input type="hidden" name="stock" value={product.stock} /> : <TextField label="Initial stock" name="stock" type="number" min={0} max={2147483647} step={1} defaultValue={0} required />}
        <TextField label="Image path" name="imageUrl" defaultValue={product?.imageUrl ?? ''} placeholder="/images/product.png" maxLength={2048} />
        {product && <Checkbox label="Active" name="active" defaultChecked={product.active} />}
        {state.error && <Feedback tone="error">{state.error}</Feedback>}
        {state.success && <Feedback tone="success">{state.success}</Feedback>}
        <Button type="submit" disabled={pending}>{pending ? 'Saving...' : product ? 'Save product' : 'Create product'}</Button>
    </form>;
}
export function StockForm({ productId }: { productId: number }) {
    const [state, action, pending] = useActionState(adjustStockAction, {});
    return <form action={action} className={styles.form}>
        <input type="hidden" name="id" value={productId} />
        <TextField label="Stock adjustment" name="adjustment" type="number" step={1} min={-2147483647} max={2147483647} required />
        {state.error && <Feedback tone="error">{state.error}</Feedback>}
        {state.success && <Feedback tone="success">{state.success}</Feedback>}
        <Button type="submit" variant="secondary" disabled={pending}>Adjust stock</Button>
    </form>;
}
