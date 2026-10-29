import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Check, Quote } from 'lucide-react'
import { StatsTicker } from '@/components/sections/StatsTicker'
import { getProductFeature, productFeatures } from '../feature-content'

export function generateStaticParams() {
  return productFeatures.map((feature) => ({ feature: feature.slug }))
}

export default function ProductFeaturePage({ params }: { params: { feature: string } }) {
  const feature = getProductFeature(params.feature)
  if (!feature) notFound()

  return (
    <div className="lp-feature-detail">
      <section className="relative overflow-hidden px-5 pb-16 pt-28 sm:px-8 lg:px-12">
        <div className="lp-feature-hero-glow absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-[1180px]">
          <Link
            href="/lp/product"
            className="text-sm font-bold text-[color:var(--text-40)] transition-colors hover:text-[color:var(--brand-soft)]"
          >
            Product
          </Link>
          <div
            className={
              'roi' in feature && feature.roi.length > 0
                ? 'mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-end'
                : 'mt-8 max-w-4xl'
            }
          >
            <div>
              <h1 className="max-w-4xl font-[family-name:var(--font-display)] text-[clamp(2.7rem,6vw,6rem)] font-extrabold leading-[0.96] tracking-[-0.065em] text-[color:var(--text)]">
                {feature.title}
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[color:var(--text-subhead)]">
                {feature.description}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/lp/request-demo"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[color:var(--brand)] px-5 text-sm font-bold text-white transition-colors hover:bg-[color:var(--brand-hover)]"
                >
                  Book a discovery call
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link href="/lp/pricing" className="lp-feature-cta-secondary">
                  Request pricing
                </Link>
              </div>
            </div>

            {'roi' in feature && feature.roi.length > 0 ? (
              <div className="lp-feature-panel p-5">
                <p className="text-sn-xs font-bold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
                  ROI signals
                </p>
                <div className="mt-5 grid gap-3">
                  {feature.roi.map((item) => (
                    <div key={item.label} className="lp-feature-subpanel p-4">
                      <p className="font-[family-name:var(--font-display)] text-4xl font-extrabold tracking-[-0.055em] text-[color:var(--text)]">
                        {item.value}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[color:var(--text-40)]">{item.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <StatsTicker />

      <section className="px-5 py-16 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-[1180px] gap-6 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <h2 className="max-w-xl font-[family-name:var(--font-display)] text-[clamp(2rem,4vw,4rem)] font-extrabold leading-none tracking-[-0.055em] text-[color:var(--text)]">
              Value without exposing the technical plumbing.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-[color:var(--text-40)]">
              Buyers do not need the full backend architecture. They need to know what improves, where time is saved,
              and how managers prove reps are ready.
            </p>
          </div>

          <div className="grid gap-3">
            {feature.how.map((step, index) => (
              <div
                key={step}
                className="lp-feature-step grid grid-cols-[44px_minmax(0,1fr)] items-start gap-4 p-5"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--brand)_12%,transparent)] text-sm font-extrabold text-[color:var(--brand-soft)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <p className="text-lg font-extrabold tracking-[-0.03em] text-[color:var(--text)]">{step}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--text-40)]">
                    This turns the feature into a business outcome: faster ramp, better coaching, and cleaner proof of
                    readiness.
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1180px]">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {feature.outcomes.map((outcome) => (
              <div key={outcome} className="lp-feature-subpanel p-5">
                <Check className="size-5 text-[color:var(--brand-soft)]" aria-hidden />
                <p className="mt-4 text-base font-extrabold tracking-[-0.03em] text-[color:var(--text)]">
                  {outcome}
                </p>
              </div>
            ))}
          </div>

          <div className="lp-feature-quote mt-8 p-7 sm:p-9">
            <Quote className="size-8 text-[color:var(--brand-soft)]" aria-hidden />
            <blockquote className="mt-5 max-w-3xl text-2xl font-extrabold leading-tight tracking-[-0.045em] text-[color:var(--text)]">
              &ldquo;{feature.testimonial}&rdquo;
            </blockquote>
            <p className="mt-4 text-sm font-bold text-[color:var(--text-40)]">{feature.author}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
