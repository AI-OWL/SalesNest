import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
        404
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--t1)]">
        Page not found
      </h1>
      <p className="max-w-md text-sm text-[color:var(--t2)]">
        That link does not match a page in SalesNest. Head back home and try again.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex items-center rounded-full bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white"
      >
        Go home
      </Link>
    </main>
  )
}
