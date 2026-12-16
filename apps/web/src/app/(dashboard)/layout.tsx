'use client';

import { useQueryClient } from '@tanstack/react-query';
import { hasWorkspacePermission } from '@linkforge/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { setActiveWorkspaceId } from '@/features/workspaces/active-workspace-store';
import { useAccount, useSelectedWorkspaceId, useWorkspaces } from '@/features/workspaces/queries';
import { authClient } from '@/lib/auth-client';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const workspaces = useWorkspaces(Boolean(session?.user));
  const selectedWorkspaceId = useSelectedWorkspaceId();
  const account = useAccount(Boolean(session?.user));
  const [signingOut, setSigningOut] = useState(false);
  const activeWorkspace =
    workspaces.data?.find((workspace) => workspace.id === selectedWorkspaceId) ??
    workspaces.data?.[0];

  useEffect(() => {
    if (!isPending && !session?.user) {
      const redirect = pathname && pathname !== '/dashboard' ? pathname : '';
      const query = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';

      router.replace(`/sign-in${query}`);
    }
  }, [isPending, pathname, router, session]);

  useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== selectedWorkspaceId) {
      setActiveWorkspaceId(activeWorkspace.id);
    }
  }, [activeWorkspace, selectedWorkspaceId]);

  if (isPending || !session?.user) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
          <p className="text-sm text-muted">Checking your session…</p>
        </div>
      </main>
    );
  }

  const canManageMembers = activeWorkspace
    ? hasWorkspacePermission(activeWorkspace.role, 'members:manage')
    : false;
  const canReadAudit = activeWorkspace
    ? hasWorkspacePermission(activeWorkspace.role, 'audit:read')
    : false;
  const isPlatformAdmin = account.data?.user.isPlatformAdmin ?? false;

  async function handleSignOut() {
    setSigningOut(true);

    try {
      await authClient.signOut();
      queryClient.clear();
      router.replace('/sign-in');
    } finally {
      setSigningOut(false);
    }
  }

  function handleWorkspaceChange(event: ChangeEvent<HTMLSelectElement>) {
    setActiveWorkspaceId(event.target.value);

    if (pathname !== '/dashboard') {
      router.push('/dashboard');
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-8">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
              LinkForge
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link
                href="/dashboard"
                aria-current={pathname === '/dashboard' ? 'page' : undefined}
                className={
                  pathname === '/dashboard'
                    ? 'rounded-md bg-ink/5 px-2.5 py-1.5 font-medium text-ink'
                    : 'rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink'
                }
              >
                Overview
              </Link>
              <Link
                href="/dashboard/links"
                aria-current={pathname.startsWith('/dashboard/links') ? 'page' : undefined}
                className={
                  pathname.startsWith('/dashboard/links')
                    ? 'rounded-md bg-ink/5 px-2.5 py-1.5 font-medium text-ink'
                    : 'rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink'
                }
              >
                Links
              </Link>
              {canManageMembers ? (
                <Link
                  href="/dashboard/members"
                  aria-current={pathname.startsWith('/dashboard/members') ? 'page' : undefined}
                  className={
                    pathname.startsWith('/dashboard/members')
                      ? 'rounded-md bg-ink/5 px-2.5 py-1.5 font-medium text-ink'
                      : 'rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink'
                  }
                >
                  Members
                </Link>
              ) : null}
              {canReadAudit ? (
                <Link
                  href="/dashboard/audit"
                  aria-current={pathname.startsWith('/dashboard/audit') ? 'page' : undefined}
                  className={
                    pathname.startsWith('/dashboard/audit')
                      ? 'rounded-md bg-ink/5 px-2.5 py-1.5 font-medium text-ink'
                      : 'rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink'
                  }
                >
                  Audit
                </Link>
              ) : null}
              {isPlatformAdmin ? (
                <Link
                  href="/admin/abuse-reports"
                  aria-current={pathname.startsWith('/admin/abuse-reports') ? 'page' : undefined}
                  className={
                    pathname.startsWith('/admin/abuse-reports')
                      ? 'rounded-md bg-ink/5 px-2.5 py-1.5 font-medium text-ink'
                      : 'rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink'
                  }
                >
                  Abuse queue
                </Link>
              ) : null}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {workspaces.data && workspaces.data.length > 1 && activeWorkspace ? (
              <label className="hidden sm:block">
                <span className="sr-only">Active workspace</span>
                <select
                  value={activeWorkspace.id}
                  onChange={handleWorkspaceChange}
                  className="h-9 max-w-56 rounded-lg border border-line bg-panel px-2.5 text-xs text-ink transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
                >
                  {workspaces.data.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name} ({workspace.role})
                    </option>
                  ))}
                </select>
              </label>
            ) : activeWorkspace ? (
              <div className="hidden rounded-full border border-line bg-canvas px-3 py-1 text-xs text-muted sm:block">
                {activeWorkspace.name}
                <span className="ml-2 font-semibold text-ink">{activeWorkspace.role}</span>
              </div>
            ) : null}
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{session.user.name}</p>
              <p className="text-xs text-muted">{session.user.email}</p>
            </div>
            <Button variant="secondary" onClick={handleSignOut} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-8 sm:px-8">{children}</main>
    </div>
  );
}
