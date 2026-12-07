'use client';
import { AccountLayout } from './account-layout';
import { Button } from '@/components/ui/button';
export function AccountError({ retry }: { retry: () => void }) {
    return <AccountLayout title="Unable to load this page.">
        <p>Please try again in a moment.</p><Button onClick={() => retry()}>Try again</Button>
    </AccountLayout>;
}
