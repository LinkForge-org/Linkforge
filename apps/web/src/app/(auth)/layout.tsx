import Link from 'next/link';
import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-6 py-8 sm:px-8">
      <header>
        <Link href="/" className="text-lg font-semibold tracking-tight">
          LinkForge
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center py-12">
        <section className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-[0_12px_40px_rgba(20,22,26,0.06)] sm:p-8">
          {children}
        </section>
      </div>

      <footer className="text-center text-xs text-muted">
        Secure sessions, workspace isolation, and role-aware access.
      </footer>
    </main>
  );
}
