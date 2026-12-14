'use client';

import { createLinkSchema, hasWorkspacePermission } from '@linkforge/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { fromDateTimeLocal } from '@/features/links/format';
import { useCreateLink } from '@/features/links/queries';
import { useActiveWorkspace } from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';

type FieldErrors = Partial<
  Record<'destinationUrl' | 'title' | 'shortCode' | 'expiresAt' | 'maxClicks', string>
>;

export default function NewLinkPage() {
  const router = useRouter();
  const workspaceQuery = useActiveWorkspace();
  const workspace = workspaceQuery.workspace;
  const createMutation = useCreateLink(workspace?.id);
  const [destinationUrl, setDestinationUrl] = useState('');
  const [title, setTitle] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [maxClicks, setMaxClicks] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const canCreate = workspace
    ? hasWorkspacePermission(workspace.role, 'links:create')
    : false;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = createLinkSchema.safeParse({
      destinationUrl,
      title: title.trim() ? title.trim() : null,
      shortCode: shortCode.trim() || undefined,
      expiresAt: fromDateTimeLocal(expiresAt),
      maxClicks: maxClicks.trim() ? Number(maxClicks) : null,
    });

    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        destinationUrl: errors.destinationUrl?.[0],
        title: errors.title?.[0],
        shortCode: errors.shortCode?.[0],
        expiresAt: errors.expiresAt?.[0],
        maxClicks: errors.maxClicks?.[0],
      });
      return;
    }

    setFieldErrors({});
    createMutation.mutate(parsed.data, {
      onSuccess: (link) => {
        router.push(`/dashboard/links/${link.id}?created=1`);
      },
      onError: (error) => {
        if (error instanceof ApiClientError) {
          if (error.code === 'SHORT_CODE_TAKEN') {
            setFieldErrors({ shortCode: 'That alias is already in use.' });
          } else if (error.code === 'SHORT_CODE_RESERVED') {
            setFieldErrors({ shortCode: 'That alias is reserved. Choose another one.' });
          }

          setFormError(error.message);
          return;
        }

        setFormError('The link could not be created. Try again.');
      },
    });
  }

  if (workspaceQuery.isPending) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-line" />
        <div className="h-96 w-full animate-pulse rounded-xl bg-line/70" />
      </div>
    );
  }

  if (workspaceQuery.error || !workspace) {
    return (
      <Alert tone="error">
        {workspaceQuery.error instanceof ApiClientError
          ? workspaceQuery.error.message
          : 'Your workspace could not be loaded.'}
      </Alert>
    );
  }

  if (!canCreate) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Alert tone="info">
          Your role does not allow creating links in this workspace. Ask an owner, admin or
          editor to create one.
        </Alert>
        <Link href="/dashboard/links" className="text-sm font-semibold text-accent">
          Back to links
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/dashboard/links"
          className="text-sm font-medium text-muted transition hover:text-ink"
        >
          ← Back to links
        </Link>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          New link
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Create a short link</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Add a destination, then optionally customise the alias, expiry and click limit.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-xl border border-line bg-panel p-6"
      >
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        <Field label="Destination URL" htmlFor="destinationUrl" error={fieldErrors.destinationUrl}>
          <Input
            id="destinationUrl"
            type="url"
            inputMode="url"
            placeholder="https://example.com/page"
            value={destinationUrl}
            onChange={(event) => setDestinationUrl(event.target.value)}
            autoFocus
            required
            aria-invalid={Boolean(fieldErrors.destinationUrl)}
          />
        </Field>

        <Field
          label="Title"
          htmlFor="title"
          hint="Optional. Helps you identify the link in your workspace."
          error={fieldErrors.title}
        >
          <Input
            id="title"
            placeholder="Launch announcement"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            aria-invalid={Boolean(fieldErrors.title)}
          />
        </Field>

        <Field
          label="Custom alias"
          htmlFor="shortCode"
          hint="Optional. Leave blank to generate a seven-character alias."
          error={fieldErrors.shortCode}
        >
          <Input
            id="shortCode"
            placeholder="summer-launch"
            value={shortCode}
            pattern="[A-Za-z0-9_-]{3,64}"
            onChange={(event) => setShortCode(event.target.value)}
            aria-invalid={Boolean(fieldErrors.shortCode)}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Expiry"
            htmlFor="expiresAt"
            hint="Optional. The link stops resolving after this time."
            error={fieldErrors.expiresAt}
          >
            <Input
              id="expiresAt"
              type="datetime-local"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              aria-invalid={Boolean(fieldErrors.expiresAt)}
            />
          </Field>

          <Field
            label="Maximum clicks"
            htmlFor="maxClicks"
            hint="Optional. Leave blank for unlimited."
            error={fieldErrors.maxClicks}
          >
            <Input
              id="maxClicks"
              type="number"
              min={1}
              step={1}
              placeholder="Unlimited"
              value={maxClicks}
              onChange={(event) => setMaxClicks(event.target.value)}
              aria-invalid={Boolean(fieldErrors.maxClicks)}
            />
          </Field>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5">
          <Link
            href="/dashboard/links"
            className="rounded-lg border border-line px-4 py-2 text-sm font-semibold transition hover:border-ink/30"
          >
            Cancel
          </Link>
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create link'}
          </Button>
        </div>
      </form>
    </div>
  );
}
