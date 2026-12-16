'use client';

import { Alert } from '@/components/ui/alert';
import { AbuseModerationQueue } from '@/features/abuse/abuse-moderation-queue';
import { useAccount } from '@/features/workspaces/queries';
import { ApiClientError } from '@/lib/api-client';

export default function AbuseAdminPage() {
  const account = useAccount();

  if (account.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-line" />
        <p className="text-sm text-muted">Checking platform administrator access…</p>
      </div>
    );
  }

  if (account.error) {
    return (
      <Alert tone="error">
        {account.error instanceof ApiClientError
          ? account.error.message
          : 'Your account could not be loaded. Refresh and try again.'}
      </Alert>
    );
  }

  if (!account.data?.user.isPlatformAdmin) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Abuse queue</h1>
        <Alert tone="error">
          Platform administrator access is required. Ask an operator to add your verified account
          email to the platform administrator allowlist.
        </Alert>
      </div>
    );
  }

  return <AbuseModerationQueue />;
}
