import type { Metadata } from 'next';
import { getProfile } from '@/lib/api/account';
import { AccountLayout } from '@/features/account/account-layout';
import { ProfileForm } from '@/features/account/profile-form';
export const metadata: Metadata = { title: 'My profile — Techstore', robots: { index: false, follow: false } };
export default async function ProfilePage() {
    const profile = await getProfile();
    return <AccountLayout title="My profile"><ProfileForm email={profile.email} displayName={profile.displayName} /></AccountLayout>;
}
