import Link from 'next/link';
import { connection } from 'next/server';
import { getCurrentUser } from '@/lib/api/user';
import { AccountMenu } from './account-menu';

export async function AccountStatus() {
    await connection();

    let user;

    try {
        user = await getCurrentUser();
    } catch {
        return <span role="status">Account unavailable</span>;
    }

    if (!user) {
        return <Link href="/login">Sign in</Link>;
    }

    return <AccountMenu user={user} />;
}
