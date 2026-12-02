import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

const dummyHashPromise = argon2.hash(randomBytes(32), {
    type: argon2.argon2id,
});

export async function verifyPassword(
    passwordHash: string | undefined,
    password: string,
): Promise<boolean> {
    const hash = passwordHash ?? await dummyHashPromise;

    return argon2.verify(hash, password);
}
