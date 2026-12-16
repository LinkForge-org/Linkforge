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

function verifyPath(email: string, destination: string, verified = false): string {
  const params = new URLSearchParams();

  if (verified) {
    params.set('verified', '1');
  } else {
    params.set('email', email);
  }

  if (destination !== '/dashboard') {
    params.set('redirect', destination);
  }

  const query = params.toString();

  return query ? `/verify-email?${query}` : '/verify-email';
}

export function SignUpForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const destination = safeRedirectPath(redirectTo);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const callbackURL = new URL(
        verifyPath(email, destination, true),
        window.location.origin,
      ).toString();
      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL,
      });

      if (result.error) {
        setError(authErrorMessage(result.error));
        return;
      }

      router.push(verifyPath(email, destination));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create your account.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm leading-6 text-muted">
          Your personal workspace is created automatically after registration.
        </p>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <Field label="Name" htmlFor="name">
        <Input
          id="name"
          name="name"
          autoComplete="name"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>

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

      <Field
        label="Password"
        htmlFor="password"
        hint="Use 10 to 128 characters. A password manager works well."
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Creating account…' : 'Create account'}
      </Button>

      <p className="text-center text-sm text-muted">
        Already have an account?{' '}
        <Link href="/sign-in" className="font-semibold text-accent hover:text-accent-strong">
          Sign in
        </Link>
      </p>
    </form>
  );
}
