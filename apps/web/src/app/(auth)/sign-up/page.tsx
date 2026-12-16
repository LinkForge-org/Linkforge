import type { Metadata } from 'next';
import { SignUpForm } from '@/features/auth/sign-up-form';

export const metadata: Metadata = {
  title: 'Create account',
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const params = await searchParams;
  const redirectTo = typeof params.redirect === 'string' ? params.redirect : undefined;

  return <SignUpForm redirectTo={redirectTo} />;
}
