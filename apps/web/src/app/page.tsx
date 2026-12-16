import Link from 'next/link';

const PILLARS = [
  {
    title: 'Dependable redirects',
    description:
      'Short links resolve quickly through a cache-first redirect path with PostgreSQL as the source of truth.',
  },
  {
    title: 'Workspace isolation',
    description:
      'Every link, domain, and analytics view is scoped to a workspace with server-side role enforcement.',
  },
  {
    title: 'Clear measurement',
    description:
      'Privacy-conscious click analytics separate durable events from the redirect response path.',
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <span className="text-lg font-semibold tracking-tight">LinkForge</span>
        <nav className="flex items-center gap-2">
          <Link
            href="/sign-in"
            className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-ink/5 hover:text-ink"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            Create account
          </Link>
        </nav>
      </header>

      <section className="flex flex-1 flex-col justify-center py-20 sm:py-28">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-accent">
          URL shortening for teams
        </p>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
          Short links, forged for clarity and control.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
          LinkForge brings dependable redirects, workspace access control, and usable analytics into
          one focused product. Registration now provisions a personal workspace automatically, with
          verified email sessions and server-enforced roles.
        </p>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link
            href="/sign-up"
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            Start with a free workspace
          </Link>
          <Link
            href="/sign-in"
            className="rounded-lg border border-line bg-panel px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-ink/30"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {PILLARS.map((pillar) => (
            <article
              key={pillar.title}
              className="rounded-xl border border-line bg-panel p-5 shadow-[0_1px_2px_rgba(20,22,26,0.04)]"
            >
              <h2 className="text-sm font-semibold tracking-tight">{pillar.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{pillar.description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-muted">
        <p>© {new Date().getFullYear()} LinkForge</p>
        <nav aria-label="Legal" className="flex flex-wrap items-center gap-4">
          <Link href="/privacy" className="transition hover:text-ink">
            Privacy
          </Link>
          <Link href="/terms" className="transition hover:text-ink">
            Terms
          </Link>
          <Link href="/acceptable-use" className="transition hover:text-ink">
            Acceptable use
          </Link>
          <Link href="/report-abuse" className="transition hover:text-ink">
            Report abuse
          </Link>
        </nav>
      </footer>
    </main>
  );
}
