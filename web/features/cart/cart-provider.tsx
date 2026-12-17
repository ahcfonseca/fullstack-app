'use client';

import type { Product } from '@/features/products/product';
import {
    createContext,
    useEffect,
    useContext,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import type { CartItem } from './cart';
import { persistCartAction } from './cart.action';

type CartContextValue = {
    items: CartItem[];
    addItem: (product: Product) => void;
    removeItem: (productId: number) => void;
    updateQuantity: (productId: number, quantity: number) => void;
    clearCart: () => void;
    checkoutLocked: boolean;
    setCheckoutLocked: (locked: boolean) => void;
    getCheckoutKey: () => string;
    persistenceStatus: 'guest' | 'saving' | 'saved' | 'error';
    flushCart: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children, accountId, initialItems, persistenceAvailable }: {
    children: ReactNode; accountId: number | null; initialItems: CartItem[]; persistenceAvailable: boolean;
}) {
    const [items, setItems] = useState<CartItem[]>(initialItems);
    const [currentAccountId, setCurrentAccountId] = useState(accountId);
    const [previousAvailability, setPreviousAvailability] = useState(persistenceAvailable);
    const [revision, setRevision] = useState(0);
    const [savedRevision, setSavedRevision] = useState(0);
    const [persistenceStatus, setPersistenceStatus] = useState<'guest' | 'saving' | 'saved' | 'error'>(accountId ? 'saved' : 'guest');
    const saveQueue = useRef<Promise<void>>(Promise.resolve());
    const saveVersion = useRef(0);
    const [checkoutLocked, setCheckoutLocked] = useState(false);

    const checkoutKeyRef = useRef<string | null>(null);

    if (previousAvailability !== persistenceAvailable) {
        setPreviousAvailability(persistenceAvailable);
        if (persistenceAvailable && accountId === currentAccountId && revision === savedRevision) {
            setItems(initialItems);
        }
    }

    if (currentAccountId !== accountId && (persistenceAvailable || accountId !== null)) {
        const hasGuestItems = currentAccountId === null && accountId !== null && items.length > 0;
        const merged = new Map(initialItems.map((item) => [item.product.id, item]));
        if (currentAccountId === null && accountId !== null) {
            for (const item of items) {
                const existing = merged.get(item.product.id);
                merged.set(item.product.id, { product: existing?.product ?? item.product, quantity: Math.min(100, (existing?.quantity ?? 0) + item.quantity) });
            }
        }
        setCurrentAccountId(accountId);
        setItems(accountId === null ? [] : [...merged.values()].slice(0, 20));
        setCheckoutLocked(false);
        setRevision(hasGuestItems ? 1 : 0);
        setSavedRevision(0);
        setPersistenceStatus(accountId ? 'saved' : 'guest');
    }

    useEffect(() => { checkoutKeyRef.current = null; saveVersion.current++; }, [accountId]);

    useEffect(() => {
        if (!accountId || !persistenceAvailable || revision <= savedRevision) return;
        const version = ++saveVersion.current;
        const input = items.map(({ product, quantity }) => ({ variantId: product.id, quantity }));
        saveQueue.current = saveQueue.current.then(async () => {
            setPersistenceStatus('saving');
            const result = await persistCartAction(input, accountId);
            if (version === saveVersion.current) {
                setPersistenceStatus(result.success ? 'saved' : 'error');
                if (result.success) setSavedRevision(revision);
            }
        }).catch(() => setPersistenceStatus('error'));
    }, [items, accountId, persistenceAvailable, revision, savedRevision]);

    async function flushCart() { await saveQueue.current; }

    function getCheckoutKey() {
        if (!checkoutKeyRef.current) {
            checkoutKeyRef.current = crypto.randomUUID();
        }

        return checkoutKeyRef.current;
    }

    function addItem(product: Product) {
        if (checkoutLocked) return;
        if (product.stock <= 0) return;
        setRevision((value) => value + 1);

        checkoutKeyRef.current = null;

        setItems((currentItems) => {
            const existing = currentItems.find(
                (item) => item.product.id === product.id,
            );

            if (!existing) {
                if (currentItems.length >= 20) return currentItems;
                return [...currentItems, { product, quantity: 1 }];
            }

            const quantityLimit = Math.min(product.stock, 100);

            if (existing.quantity >= quantityLimit) {
                return currentItems;
            }

            return currentItems.map((item) =>
                item.product.id === product.id
                    ? { product, quantity: item.quantity + 1 }
                    : item,
            );
        });
    }

    function removeItem(productId: number) {
        if (checkoutLocked) return;
        setRevision((value) => value + 1);
        checkoutKeyRef.current = null;

        setItems((currentItems) =>
            currentItems.filter(
                (item) => item.product.id !== productId,
            ),
        );
    }

    function updateQuantity(productId: number, quantity: number) {
        if (checkoutLocked) return;
        if (!Number.isInteger(quantity) || quantity < 1) return;
        setRevision((value) => value + 1);

        checkoutKeyRef.current = null;

        setItems((currentItems) =>
            currentItems.map((item) => {
                if (item.product.id !== productId) return item;

                const quantityLimit = Math.min(item.product.stock, 100);

                if (quantity > quantityLimit) return item;

                return { ...item, quantity };
            }),
        );
    }

    function clearCart() {
        setRevision((value) => value + 1);
        checkoutKeyRef.current = null;
        setItems([]);
    }

    return (
        <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, clearCart, checkoutLocked, setCheckoutLocked, getCheckoutKey, flushCart, persistenceStatus: !persistenceAvailable ? 'error' : !accountId ? 'guest' : revision > savedRevision && persistenceStatus !== 'error' ? 'saving' : persistenceStatus }}>
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const context = useContext(CartContext);

    if (!context) {
        throw new Error('useCart must be used within CartProvider.');
    }

    return context;
}
