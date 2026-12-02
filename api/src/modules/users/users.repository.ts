import type { Pool } from 'pg';

type UserProfile = {
  id: number;
  email: string;
  role: 'customer' | 'admin';
};

export async function findUserProfileById(
  db: Pool,
  userId: number,
): Promise<UserProfile | undefined> {
  const result = await db.query<UserProfile>(
    `SELECT id, email, role
     FROM users
     WHERE id = $1`,
    [userId],
  );

  return result.rows[0];
}
