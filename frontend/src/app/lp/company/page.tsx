import Link from 'next/link';

export default function MarketingCompanyPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-20 sm:py-28">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Company</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">About SalesNest</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Mission, team, and how we work with enablement leaders. This is a dedicated page — not a section on the home
        scroll — so visitors can explore without leaving a simple landing story.
      </p>
      <p className="mt-10">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}
