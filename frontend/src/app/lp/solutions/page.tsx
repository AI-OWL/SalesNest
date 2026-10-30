import Link from 'next/link'

export default function MarketingSolutionsPage() {
  return (
    <div className="lp-page">
      <header className="lp-page-header max-w-4xl text-left sm:text-center">
        <p className="section-eyebrow">Solutions</p>
        <h1 className="lp-h1 sm:text-center">Training that fits how your team sells</h1>
        <p className="lp-lead sm:text-center">
          SalesNest helps revenue teams train, practice, coach, and measure readiness, whether you
          run one location or many.
        </p>
      </header>

      <div className="mx-auto mt-14 flex max-w-4xl justify-center">
        <Link href="/lp/request-demo" className="lp-cta">
          Book a discovery call
        </Link>
      </div>
    </div>
  )
}
