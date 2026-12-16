import type { Metadata } from 'next';
import { VerifyEmailPanel } from '@/features/auth/verify-email-panel';

export const metadata: Metadata = {
  title: 'Verify email',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    verified?: string;
    error?: string;
    redirect?: string;
  }>;
}) {
  const params = await searchParams;
  const email = typeof params.email === 'string' ? params.email : undefined;
  const verified = params.verified === '1';
  const redirectTo = typeof params.redirect === 'string' ? params.redirect : undefined;
  const callbackError =
    typeof params.error === 'string'
      ? 'This verification link is invalid or has expired. Request a new one.'
      : undefined;

  return (
    <VerifyEmailPanel
      initialEmail={email}
      verified={verified}
      callbackError={callbackError}
      redirectTo={redirectTo}
    />
  );
}
