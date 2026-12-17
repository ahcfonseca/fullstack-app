import { CatalogCategoryProvider } from '@/features/products/catalog-category';
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";
import { CartProvider } from '@/features/cart/cart-provider';
import { getCurrentUser } from '@/lib/api/user';
import { accountRequest } from '@/lib/api/account';
import { savedCartSchema } from '@/features/cart/cart.schema';
import type { CartItem } from '@/features/cart/cart';

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Techstore — Tech for a life well lived",
  description: "Thoughtfully chosen tech. Beautifully designed for the way you move through life.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  let accountId: number | null = null;
  let initialItems: CartItem[] = [];
  let persistenceAvailable = true;
  try {
    const user = await getCurrentUser();
    accountId = user?.id ?? null;
    if (user) {
      const response = await accountRequest('/cart');
      if (!response.ok) throw new Error('Unable to load saved bag.');
      initialItems = savedCartSchema.parse(await response.json()).items;
    }
  } catch { persistenceAvailable = false; }

  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <CartProvider accountId={accountId} initialItems={initialItems} persistenceAvailable={persistenceAvailable}>
          <CatalogCategoryProvider>{children}</CatalogCategoryProvider>
        </CartProvider>
      </body>
    </html>
  );
}
