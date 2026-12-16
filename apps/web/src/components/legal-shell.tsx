import Link from 'next/link';
import type { ReactNode } from 'react';
import { LEGAL_LAST_UPDATED, SUPPORT_EMAIL } from '@/lib/site';

const LEGAL_NAVIGATION = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/acceptable-use', label: 'Acceptable use' },
  { href: '/report-abuse', label: 'Report abuse' },
];

export function LegalShell({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-6 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          LinkForge
        </Link>
        <nav aria-label="Legal" className="flex flex-wrap items-center gap-1 text-sm">
          {LEGAL_NAVIGATION.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-2.5 py-1.5 font-medium text-muted transition hover:bg-ink/5 hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <article className="mx-auto w-full max-w-3xl flex-1 py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Legal</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-4 text-base leading-7 text-muted">{summary}</p>
        <p className="mt-2 text-xs text-muted">Last updated: {LEGAL_LAST_UPDATED}</p>

        <div className="mt-8 space-y-4 text-sm leading-7 text-muted [&_a]:font-medium [&_a]:text-accent [&_a]:hover:text-accent-strong [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_li]:pl-1 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
      </article>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-muted">
        <p>© {new Date().getFullYear()} LinkForge. All rights reserved.</p>
        <p>
          Questions?{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-accent">
            {SUPPORT_EMAIL}
          </a>
        </p>
      </footer>
    </main>
  );
}
