'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';
import { safeRedirectPath } from '@/lib/navigation';
import { authErrorMessage } from './auth-errors';

export function SignInForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const destination = safeRedirectPath(redirectTo);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setPending(true);

    try {
      const result = await authClient.signIn.email({
        email,
        password,
      });

      if (result.error) {
        setNeedsVerification(result.error.code === 'EMAIL_NOT_VERIFIED');
        setError(authErrorMessage(result.error));
        return;
      }

      router.replace(destination);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm leading-6 text-muted">
          Sign in to manage your short links and workspace.
        </p>
      </div>

      {error ? (
        <Alert tone="error">
          {error}
          {needsVerification ? (
            <>
              {' '}
              <Link
                href={`/verify-email?email=${encodeURIComponent(email)}`}
                className="font-semibold underline"
              >
                Resend the verification email
              </Link>
              .
            </>
          ) : null}
        </Alert>
      ) : null}

      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <div className="flex justify-end">
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-accent hover:text-accent-strong"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>

      <p className="text-center text-sm text-muted">
        New to LinkForge?{' '}
        <Link href="/sign-up" className="font-semibold text-accent hover:text-accent-strong">
          Create an account
        </Link>
      </p>
    </form>
  );
}
