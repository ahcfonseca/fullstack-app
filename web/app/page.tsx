import { SiteHeader } from "@/components/layout/site-header";

import type { Metadata } from 'next';
import { StorefrontHero } from "@/features/products/storefront-hero";
import { Suspense } from 'react';
import { Container } from '@/components/layout/container';
import { ProductCatalogSection } from '@/features/products/product-catalog-section';
import { CatalogCategoryProvider } from '@/features/products/catalog-category';
import { AudioCampaign } from "@/features/products/audio-campaign";
import { ServicePromises } from "@/components/layout/service-promises";
import { Journal } from "@/features/journal/journal";
import { Newsletter } from "@/features/newsletter/newsletter";
import { SiteFooter } from "@/components/layout/site-footer";
import { AccountStatus } from '@/features/auth/account-status';

const title = 'Techstore — Tech for a life well lived';
const description = 'Thoughtfully chosen tech. Beautifully designed for the way you move through life.';
const homeUrl = 'https://fullstack-app-ogsd.vercel.app/';

export const metadata: Metadata = {
  metadataBase: new URL(homeUrl),
  title,
  description,
  alternates: { canonical: homeUrl },
  openGraph: {
    type: 'website',
    url: homeUrl,
    siteName: 'Techstore',
    title,
    description,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    images: [{ url: '/opengraph-image', alt: 'Techstore — Less noise. More possibility.' }],
    title,
    description,
  },
};

export default function Home() {
  return (
    <CatalogCategoryProvider>
      <SiteHeader
        account={
          <Suspense fallback={<span role="status">Loading account...</span>}>
            <AccountStatus />
          </Suspense>
        }
      />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <StorefrontHero
          imageSrc="/images/hero-product.png"
          imageAlt="Sage green Studio One wireless headphones on a soft green background"
        />
        <div id="products" style={{ scrollMarginTop: '5.5rem' }}>
          <Suspense
            fallback={
              <Container>
                <p role="status">Loading products...</p>
              </Container>
            }
          >
            <ProductCatalogSection />
          </Suspense>
        </div>
        <AudioCampaign
          imageSrc="/images/Everyday listening campaign.png"
          imageAlt="A person enjoying music outdoors wearing sage green headphones"
        />
        <ServicePromises />
        <Journal />
        <Newsletter />
      </main>
      <SiteFooter />
    </CatalogCategoryProvider>
  );
}
