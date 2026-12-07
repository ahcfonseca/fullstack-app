import type { Pool } from 'pg';
type Profile = { id: number; email: string; role: 'customer' | 'admin'; displayName: string };
export async function findProfile(db: Pool, customerId: number) {
  const result = await db.query<Profile>(
    'SELECT id, email, role, display_name AS "displayName" FROM users WHERE id=$1', [customerId],
  );
  return result.rows[0];
}
export async function updateProfile(db: Pool, customerId: number, email: string, displayName: string) {
  const result = await db.query<Profile>(
    `UPDATE users SET email=$2, display_name=$3 WHERE id=$1
     RETURNING id, email, role, display_name AS "displayName"`, [customerId, email, displayName],
  );
  return result.rows[0];
}
