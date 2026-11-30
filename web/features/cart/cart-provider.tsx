'use client';

import type { Product } from '@/features/products/product';
import {
    createContext,
    useContext,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import type { CartItem } from './cart';

type CartContextValue = {
    items: CartItem[];
    addItem: (product: Product) => void;
    removeItem: (productId: number) => void;
    updateQuantity: (productId: number, quantity: number) => void;
    clearCart: () => void;
    checkoutLocked: boolean;
    setCheckoutLocked: (locked: boolean) => void;
    getCheckoutKey: () => string;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<CartItem[]>([]);
    const [checkoutLocked, setCheckoutLocked] = useState(false);

    const checkoutKeyRef = useRef<string | null>(null);

    function getCheckoutKey() {
        if (!checkoutKeyRef.current) {
            checkoutKeyRef.current = crypto.randomUUID();
        }

        return checkoutKeyRef.current;
    }

    function addItem(product: Product) {
        if (checkoutLocked) return;
        if (product.stock <= 0) return;

        checkoutKeyRef.current = null;

        setItems((currentItems) => {
            const existing = currentItems.find(
                (item) => item.product.id === product.id,
            );

            if (!existing) {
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
        checkoutKeyRef.current = null;
        setItems([]);
    }

    return (
        <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, clearCart, checkoutLocked, setCheckoutLocked, getCheckoutKey }}>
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
