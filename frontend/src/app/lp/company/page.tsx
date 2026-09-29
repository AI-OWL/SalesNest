import Link from 'next/link'

const principles = [
  'Practice should happen before real pipeline is at risk.',
  'Training should sound like the company, not a generic script.',
  'Managers deserve clear readiness signals, not more dashboards.',
]

export default function MarketingCompanyPage() {
  return (
    <div className="lp-page">
      <header className="lp-page-header max-w-4xl text-left sm:text-center">
        <p className="section-eyebrow">Company</p>
        <h1 className="lp-h1 sm:text-center">
          We help sales teams train before the stakes are real
        </h1>
        <p className="lp-lead sm:text-center">
          SalesNest exists for teams that want onboarding, coaching, and practice to be specific to their product,
          buyers, objections, and revenue motion.
        </p>
      </header>

      <div className="mx-auto mt-14 grid max-w-5xl gap-4 md:grid-cols-3">
        {principles.map((principle, index) => (
          <div key={principle} className="lp-surface p-6">
            <p className="section-eyebrow text-xs">0{index + 1}</p>
            <p className="lp-surface-title mt-4 text-lg">{principle}</p>
          </div>
        ))}
      </div>

      <div className="mx-auto mt-10 max-w-4xl lp-surface p-6 sm:p-8">
        <h2 className="lp-surface-title text-2xl">Built for modern revenue teams</h2>
        <p className="lp-surface-body mt-3 sm:text-base">
          We are focused on the workflow from Company Information to Hatch generated modules to voice role play to manager
          analytics. The goal is simple: every rep gets safer, sharper practice before touching real leads.
        </p>
        <Link href="/lp/request-demo" className="lp-cta mt-6">
          Talk to us
        </Link>
      </div>
    </div>
  )
}
