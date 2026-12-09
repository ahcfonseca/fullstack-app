import { AccountLayout } from '@/features/account/account-layout';
import { LoadingState } from '@/components/ui/skeleton';
export default function Loading() { return <AccountLayout title="Product administration"><LoadingState label="Loading products..." /></AccountLayout>; }
