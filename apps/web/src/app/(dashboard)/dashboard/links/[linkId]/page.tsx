'use client';

import {
  hasWorkspacePermission,
  updateLinkSchema,
  type LinkStatusContract,
  type LinkSummary,
} from '@linkforge/contracts';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LinkAnalytics } from '@/features/analytics/link-analytics';
import { CopyLinkButton } from '@/features/links/copy-link-button';
import {
  destinationHost,
  formatDateTime,
  fromDateTimeLocal,
  toDateTimeLocal,
} from '@/features/links/format';
import { LinkStatusBadge } from '@/features/links/link-status-badge';
import { useDeleteLink, useLink, useUpdateLink } from '@/features/links/queries';
import { useActiveWorkspace } from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';

type FieldErrors = Partial<Record<'destinationUrl' | 'title' | 'expiresAt' | 'maxClicks', string>>;

function errorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'The request could not be completed. Try again.';
}

function LinkDetail({ link }: { link: LinkSummary }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspaceQuery = useActiveWorkspace();
  const workspace = workspaceQuery.workspace;
  const updateMutation = useUpdateLink(workspace?.id);
  const deleteMutation = useDeleteLink(workspace?.id);
  const [destinationUrl, setDestinationUrl] = useState(link.destinationUrl);
  const [title, setTitle] = useState(link.title ?? '');
  const [status, setStatus] = useState<LinkStatusContract>(link.status);
  const [expiresAt, setExpiresAt] = useState(toDateTimeLocal(link.expiresAt));
  const [maxClicks, setMaxClicks] = useState(link.maxClicks?.toString() ?? '');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showCreated, setShowCreated] = useState(searchParams.get('created') === '1');

  const canUpdate = workspace ? hasWorkspacePermission(workspace.role, 'links:update') : false;
  const canDelete = workspace ? hasWorkspacePermission(workspace.role, 'links:delete') : false;

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaved(false);

    const parsed = updateLinkSchema.safeParse({
      destinationUrl,
      title: title.trim() ? title.trim() : null,
      status,
      expiresAt: fromDateTimeLocal(expiresAt),
      maxClicks: maxClicks.trim() ? Number(maxClicks) : null,
    });

    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        destinationUrl: errors.destinationUrl?.[0],
        title: errors.title?.[0],
        expiresAt: errors.expiresAt?.[0],
        maxClicks: errors.maxClicks?.[0],
      });
      return;
    }

    setFieldErrors({});
    updateMutation.mutate(
      { linkId: link.id, input: parsed.data },
      {
        onSuccess: () => setSaved(true),
        onError: (error) => setFormError(errorMessage(error)),
      },
    );
  }

  function handleDelete() {
    const confirmed = window.confirm(
      `Delete ${link.shortUrl}? Analytics remain stored, but the short code can be reused.`,
    );

    if (!confirmed) {
      return;
    }

    deleteMutation.mutate(link.id, {
      onSuccess: () => {
        router.push('/dashboard/links');
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/links"
          className="text-sm font-medium text-muted transition hover:text-ink"
        >
          ← Back to links
        </Link>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Link details
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              {link.title ?? link.shortCode}
            </h1>
            <p className="mt-2 font-mono text-sm text-muted">{link.shortUrl}</p>
          </div>
          <div className="flex items-center gap-3">
            <LinkStatusBadge link={link} />
            <CopyLinkButton value={link.shortUrl} label="Copy short URL" />
          </div>
        </div>
      </div>

      {showCreated ? (
        <Alert tone="success" className="flex flex-wrap items-center justify-between gap-3">
          <span>Short link created. Copy it now or keep customising it below.</span>
          <button
            type="button"
            className="text-xs font-semibold underline underline-offset-2"
            onClick={() => setShowCreated(false)}
          >
            Dismiss
          </button>
        </Alert>
      ) : null}

      <LinkAnalytics workspaceId={link.workspaceId} linkId={link.id} />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="space-y-5 rounded-xl border border-line bg-panel p-6">
          <div>
            <h2 className="text-lg font-semibold">Edit link</h2>
            <p className="mt-1 text-sm text-muted">
              Changes apply immediately to future redirects.
            </p>
          </div>

          {!canUpdate ? (
            <Alert tone="info">
              Your role can view this link but cannot edit it. Ask an owner, admin or editor for
              changes.
            </Alert>
          ) : null}

          {saved ? <Alert tone="success">Link updated.</Alert> : null}
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          {deleteMutation.error ? (
            <Alert tone="error">{errorMessage(deleteMutation.error)}</Alert>
          ) : null}

          <form onSubmit={handleSave} noValidate className="space-y-5">
            <fieldset disabled={!canUpdate || updateMutation.isPending} className="space-y-5">
              <Field
                label="Destination URL"
                htmlFor="destinationUrl"
                error={fieldErrors.destinationUrl}
              >
                <Input
                  id="destinationUrl"
                  type="url"
                  inputMode="url"
                  value={destinationUrl}
                  onChange={(event) => setDestinationUrl(event.target.value)}
                  required
                  aria-invalid={Boolean(fieldErrors.destinationUrl)}
                />
              </Field>

              <Field label="Title" htmlFor="title" error={fieldErrors.title}>
                <Input
                  id="title"
                  value={title}
                  maxLength={200}
                  placeholder="Untitled link"
                  onChange={(event) => setTitle(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.title)}
                />
              </Field>

              <Field
                label="Status"
                htmlFor="status"
                hint="Paused and disabled links do not resolve."
              >
                <Select
                  id="status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as LinkStatusContract)}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="disabled">Disabled</option>
                </Select>
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Expiry"
                  htmlFor="expiresAt"
                  hint="Leave blank for no expiry."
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
                  hint="Leave blank for unlimited."
                  error={fieldErrors.maxClicks}
                >
                  <Input
                    id="maxClicks"
                    type="number"
                    min={link.clickCount || 1}
                    step={1}
                    value={maxClicks}
                    placeholder="Unlimited"
                    onChange={(event) => setMaxClicks(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.maxClicks)}
                  />
                </Field>
              </div>
            </fieldset>

            {canUpdate ? (
              <div className="flex justify-end border-t border-line pt-5">
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            ) : null}
          </form>
        </section>

        <aside className="space-y-5">
          <section className="rounded-xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-muted">
              Link facts
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Clicks</dt>
                <dd className="font-medium tabular-nums">
                  {link.clickCount}
                  {link.maxClicks ? ` / ${link.maxClicks}` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Domain</dt>
                <dd className="font-medium">{link.domain.hostname}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Destination</dt>
                <dd className="max-w-[60%] truncate text-right font-medium">
                  <a
                    href={link.destinationUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-accent hover:underline"
                    title={link.destinationUrl}
                  >
                    {destinationHost(link.destinationUrl)}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Expires</dt>
                <dd className="text-right font-medium">
                  {link.expiresAt ? formatDateTime(link.expiresAt) : 'Never'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Created</dt>
                <dd className="text-right font-medium">{formatDateTime(link.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Updated</dt>
                <dd className="text-right font-medium">{formatDateTime(link.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          {canDelete ? (
            <section className="rounded-xl border border-danger/25 bg-danger/5 p-5">
              <h2 className="text-sm font-semibold text-danger">Danger zone</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Deleting a link hides it from your workspace and makes its short code available
                again.
              </p>
              <Button
                variant="danger"
                className="mt-4"
                disabled={deleteMutation.isPending}
                onClick={handleDelete}
              >
                {deleteMutation.isPending ? 'Deleting…' : 'Delete link'}
              </Button>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function LinkDetailState() {
  const params = useParams<{ linkId: string }>();
  const workspaceQuery = useActiveWorkspace();
  const linkQuery = useLink(workspaceQuery.workspace?.id, params.linkId);

  if (workspaceQuery.isPending || linkQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-line" />
        <div className="h-96 w-full animate-pulse rounded-xl bg-line/70" />
      </div>
    );
  }

  if (workspaceQuery.error || linkQuery.error) {
    return <Alert tone="error">{errorMessage(workspaceQuery.error ?? linkQuery.error)}</Alert>;
  }

  if (!linkQuery.data) {
    return (
      <div className="space-y-4">
        <Alert tone="error">This link could not be found in your workspace.</Alert>
        <Link href="/dashboard/links" className="text-sm font-semibold text-accent">
          Back to links
        </Link>
      </div>
    );
  }

  return <LinkDetail key={linkQuery.data.id} link={linkQuery.data} />;
}

export default function LinkDetailPage() {
  return (
    <Suspense fallback={<div className="h-96 w-full animate-pulse rounded-xl bg-line/70" />}>
      <LinkDetailState />
    </Suspense>
  );
}
