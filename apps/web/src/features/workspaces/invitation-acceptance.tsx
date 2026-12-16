'use client';

import { useQueryClient } from '@tanstack/react-query';
import { type WorkspaceInvitationStatus, type WorkspaceRoleContract } from '@linkforge/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/features/links/format';
import { setActiveWorkspaceId } from '@/features/workspaces/active-workspace-store';
import {
  invitationPreviewQueryKey,
  useAcceptWorkspaceInvitation,
  useInvitationPreview,
} from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';

const ROLE_LABELS: Record<WorkspaceRoleContract, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

const STATUS_MESSAGES: Record<Exclude<WorkspaceInvitationStatus, 'pending'>, string> = {
  accepted: 'This invitation has already been accepted.',
  expired: 'This invitation has expired. Ask a workspace owner or admin for a new one.',
  revoked: 'This invitation has been revoked and can no longer be used.',
};

const STATUS_LABELS: Record<WorkspaceInvitationStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  expired: 'Expired',
  revoked: 'Revoked',
};

function statusTone(
  status: WorkspaceInvitationStatus,
): 'accent' | 'success' | 'warning' | 'neutral' {
  if (status === 'pending') {
    return 'accent';
  }

  if (status === 'accepted') {
    return 'success';
  }

  if (status === 'expired') {
    return 'warning';
  }

  return 'neutral';
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.code === 'INVITATION_NOT_FOUND') {
      return 'This invitation link is invalid or no longer exists.';
    }

    return error.message;
  }

  return 'The invitation could not be loaded. Refresh and try again.';
}

function roleLabel(role: WorkspaceRoleContract): string {
  return ROLE_LABELS[role];
}

export function InvitationAcceptance({ token }: { token: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const preview = useInvitationPreview(token);
  const accept = useAcceptWorkspaceInvitation(token);
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [actionError, setActionError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [switchingError, setSwitchingError] = useState<string | null>(null);
  const invitationPath = `/invitations/${token}`;
  const signInHref = `/sign-in?redirect=${encodeURIComponent(invitationPath)}`;
  const signUpHref = `/sign-up?redirect=${encodeURIComponent(invitationPath)}`;

  async function handleSwitchAccount() {
    setSwitching(true);
    setSwitchingError(null);

    try {
      await authClient.signOut();
      queryClient.clear();
      router.push(signInHref);
    } catch {
      setSwitchingError('Could not sign out. Try again.');
    } finally {
      setSwitching(false);
    }
  }

  function handleAccept() {
    setActionError(null);
    accept.mutate(undefined, {
      onSuccess: (result) => {
        setActiveWorkspaceId(result.workspaceId);
      },
      onError: (error) => {
        setActionError(errorMessage(error));
        void queryClient.invalidateQueries({
          queryKey: invitationPreviewQueryKey(token),
        });
      },
    });
  }

  if (preview.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-line" />
        <div className="h-40 animate-pulse rounded-xl bg-line/70" />
      </div>
    );
  }

  if (preview.error || !preview.data) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight">Invitation unavailable</h1>
        <Alert tone="error">{errorMessage(preview.error)}</Alert>
        <Link
          href="/"
          className="inline-flex text-sm font-semibold text-accent hover:text-accent-strong"
        >
          Back to LinkForge
        </Link>
      </div>
    );
  }

  const invitation = preview.data;

  if (accept.data) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Invitation accepted
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">You&apos;re in</h1>
        </div>

        <Alert tone="success">
          {accept.data.alreadyMember
            ? `You already had access to ${invitation.workspaceName}.`
            : `You joined ${invitation.workspaceName} as ${roleLabel(accept.data.role)}.`}
        </Alert>

        <Link
          href="/dashboard"
          className="inline-flex w-full items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
        >
          Open dashboard
        </Link>
      </div>
    );
  }

  const status = invitation.status;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Workspace invitation
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{invitation.workspaceName}</h1>
          <Badge tone={statusTone(status)}>{STATUS_LABELS[status]}</Badge>
        </div>
        <p className="text-sm leading-6 text-muted">
          {invitation.inviterName
            ? `${invitation.inviterName} invited you to join as ${roleLabel(invitation.role)}.`
            : `You have been invited to join as ${roleLabel(invitation.role)}.`}
        </p>
      </div>

      <dl className="grid gap-3 rounded-lg border border-line bg-canvas p-4 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Invited email
          </dt>
          <dd className="mt-1 break-all font-medium text-ink">{invitation.email}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Role</dt>
          <dd className="mt-1 text-ink">{roleLabel(invitation.role)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            {status === 'expired' ? 'Expired' : 'Expires'}
          </dt>
          <dd className="mt-1 text-ink">{formatDateTime(invitation.expiresAt)}</dd>
        </div>
      </dl>

      {status !== 'pending' ? (
        <>
          <Alert tone={status === 'accepted' ? 'success' : 'error'}>
            {STATUS_MESSAGES[status]}
          </Alert>
          <Link
            href="/dashboard"
            className="inline-flex w-full items-center justify-center rounded-lg border border-line bg-panel px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink/30"
          >
            Go to dashboard
          </Link>
        </>
      ) : sessionPending ? (
        <p className="text-sm text-muted">Checking your session...</p>
      ) : !session?.user ? (
        <div className="space-y-3">
          <p className="text-sm leading-6 text-muted">
            Sign in with <span className="font-medium text-ink">{invitation.email}</span> to accept
            this invitation.
          </p>
          <Link
            href={signInHref}
            className="inline-flex w-full items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            Sign in to accept
          </Link>
          <p className="text-center text-sm text-muted">
            New to LinkForge?{' '}
            <Link href={signUpHref} className="font-semibold text-accent hover:text-accent-strong">
              Create an account
            </Link>
          </p>
        </div>
      ) : switchingError ? (
        <>
          <Alert tone="error">{switchingError}</Alert>
          <Button
            variant="secondary"
            className="w-full"
            disabled={switching}
            onClick={handleSwitchAccount}
          >
            {switching ? 'Signing out...' : 'Sign out and switch account'}
          </Button>
        </>
      ) : session.user.email.toLowerCase() !== invitation.email.toLowerCase() ? (
        <div className="space-y-3">
          <Alert tone="error">
            You are signed in as {session.user.email}, but this invitation was sent to{' '}
            {invitation.email}.
          </Alert>
          <Button
            variant="secondary"
            className="w-full"
            disabled={switching}
            onClick={handleSwitchAccount}
          >
            {switching ? 'Signing out...' : 'Sign out and switch account'}
          </Button>
        </div>
      ) : !session.user.emailVerified ? (
        <div className="space-y-3">
          <Alert tone="error">Verify your email address before accepting this invitation.</Alert>
          <Link
            href={`/verify-email?email=${encodeURIComponent(invitation.email)}`}
            className="inline-flex w-full items-center justify-center rounded-lg border border-line bg-panel px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink/30"
          >
            Resend verification email
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {actionError ? <Alert tone="error">{actionError}</Alert> : null}
          <p className="text-sm leading-6 text-muted">
            You are signed in as <span className="font-medium text-ink">{session.user.email}</span>.
            Accept to join the workspace with the {roleLabel(invitation.role)} role.
          </p>
          <Button className="w-full" disabled={accept.isPending} onClick={handleAccept}>
            {accept.isPending ? 'Accepting...' : `Accept ${roleLabel(invitation.role)} invitation`}
          </Button>
        </div>
      )}
    </div>
  );
}
