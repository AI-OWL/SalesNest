import Link from 'next/link'

const principles = [
  'Practice should happen before real pipeline is at risk.',
  'Training should sound like the company, not a generic script.',
  'Managers deserve clear readiness signals, not more dashboards.',
]

export default function MarketingCompanyPage() {
  return (
    <div className="px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Company</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          We help sales teams train before the stakes are real
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          SalesNest exists for teams that want onboarding, coaching, and practice to be specific to their product,
          buyers, objections, and revenue motion.
        </p>
      </div>

      <div className="mx-auto mt-14 grid max-w-5xl gap-5 md:grid-cols-3">
        {principles.map((principle, index) => (
          <div key={principle} className="rounded-2xl border border-border bg-card p-6">
            <p className="text-sm font-semibold text-primary">0{index + 1}</p>
            <p className="mt-4 text-lg font-semibold leading-snug text-foreground">{principle}</p>
          </div>
        ))}
      </div>

      <div className="mx-auto mt-12 max-w-4xl rounded-2xl border border-border bg-card p-6 sm:p-8">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Built for modern revenue teams</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          We are focused on the workflow from Company DNA to AI-generated modules to voice role-play to manager
          analytics. The goal is simple: every rep gets safer, sharper practice before touching real leads.
        </p>
        <Link href="/lp/request-demo" className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
          Talk to us
        </Link>
      </div>
    </div>
  )
}
