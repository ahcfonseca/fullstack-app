'use server';

import { loginSchema } from './login.schema';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authenticateUser } from '@/lib/api/auth';

export type LoginState = {
  error?: string;
};

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return {
      error: 'Enter a valid email address and password.',
    };
  }

  let session;

  try {
    session = await authenticateUser(parsed.data);
  } catch {
    return {
      error: 'Unable to sign in right now. Please try again later.',
    };
  }

  if (!session) {
    return {
      error: 'Invalid email or password.',
    };
  }

  const cookieStore = await cookies();

  cookieStore.set('session', session.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60,
  });

  redirect('/');
}