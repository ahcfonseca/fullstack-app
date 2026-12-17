import { Suspense, type ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { AccountStatus } from '@/features/auth/account-status';

export default function OrdersLayout({ children }: { children: ReactNode }) {
    return (
        <>
            <SiteHeader account={
                <Suspense fallback={<span role="status">Loading account...</span>}>
                    <AccountStatus />
                </Suspense>
            } />
            {children}
            <SiteFooter />
        </>
    );
}
