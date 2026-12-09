import { AccountLayout } from '@/features/account/account-layout';
import { LoadingState } from '@/components/ui/skeleton';
export default function Loading() { return <AccountLayout title="My profile"><LoadingState label="Loading your profile..." /></AccountLayout>; }
