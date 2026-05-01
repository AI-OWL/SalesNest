import Link from 'next/link';

export default function MarketingProductPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-20 sm:py-28">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Product</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">What SalesNest does</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Pre-training, AI practice, and manager visibility in one place — so reps ramp with context, not generic scripts.
        Full product story and screenshots will live on this page.
      </p>
      <Link
        href="/lp/request-demo"
        className="mt-8 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        Request a demo →
      </Link>
      <p className="mt-10">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}
