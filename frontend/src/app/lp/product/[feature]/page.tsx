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
    <main className="bg-[#101012] text-[#F2F2F7]">
      <section className="relative overflow-hidden px-5 pb-16 pt-28 sm:px-8 lg:px-12">
        <div className="absolute inset-0 bg-[radial-gradient(900px_420px_at_24%_12%,rgba(79,142,247,0.18),transparent_68%),radial-gradient(760px_420px_at_84%_16%,rgba(36,57,103,0.28),transparent_70%)]" aria-hidden />
        <div className="relative mx-auto max-w-[1180px]">
          <Link href="/lp/product" className="text-sm font-bold text-[#8E8E9A] hover:text-[#6FA3FF]">
            Product
          </Link>
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-end">
            <div>
              <p className="section-eyebrow">{feature.eyebrow}</p>
              <h1 className="mt-4 max-w-4xl font-[family-name:var(--font-display)] text-[clamp(2.7rem,6vw,6rem)] font-extrabold leading-[0.96] tracking-[-0.065em]">
                {feature.title}
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#A7A7B2]">{feature.description}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/lp/request-demo" className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#4F8EF7] px-5 text-sm font-bold text-white hover:bg-[#3D7DE0]">
                  Book a demo
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link href="/lp/pricing" className="inline-flex h-12 items-center rounded-xl border border-white/[0.12] px-5 text-sm font-bold text-[#F2F2F7] hover:border-[#4F8EF7]/60 hover:bg-[#4F8EF7]/10">
                  Request pricing
                </Link>
              </div>
            </div>

            <div className="rounded-[24px] border border-white/[0.09] bg-[#1C1C1F] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.26)]">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#62626C]">ROI signals</p>
              <div className="mt-5 grid gap-3">
                {feature.roi.map((item) => (
                  <div key={item.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-4">
                    <p className="font-[family-name:var(--font-display)] text-4xl font-extrabold tracking-[-0.055em] text-[#F2F2F7]">{item.value}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#8E8E9A]">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <StatsTicker />

      <section className="px-5 py-16 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-[1180px] gap-6 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <p className="section-eyebrow">How it helps</p>
            <h2 className="mt-3 max-w-xl font-[family-name:var(--font-display)] text-[clamp(2rem,4vw,4rem)] font-extrabold leading-none tracking-[-0.055em]">
              Value without exposing the technical plumbing.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-[#8E8E9A]">
              Buyers do not need the full backend architecture. They need to know what improves, where time is saved,
              and how managers prove reps are ready.
            </p>
          </div>

          <div className="grid gap-3">
            {feature.how.map((step, index) => (
              <div key={step} className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-4 rounded-2xl border border-white/[0.08] bg-[#1C1C1F] p-5">
                <span className="flex size-11 items-center justify-center rounded-xl bg-[#4F8EF7]/12 text-sm font-extrabold text-[#6FA3FF]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <p className="text-lg font-extrabold tracking-[-0.03em] text-[#F2F2F7]">{step}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#8E8E9A]">
                    This turns the feature into a business outcome: faster ramp, better coaching, and cleaner proof of readiness.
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
              <div key={outcome} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-5">
                <Check className="size-5 text-[#6FA3FF]" aria-hidden />
                <p className="mt-4 text-base font-extrabold tracking-[-0.03em] text-[#F2F2F7]">{outcome}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-[24px] border border-white/[0.08] bg-[radial-gradient(700px_240px_at_20%_0%,rgba(79,142,247,0.18),transparent_70%),#1C1C1F] p-7 sm:p-9">
            <Quote className="size-8 text-[#6FA3FF]" aria-hidden />
            <blockquote className="mt-5 max-w-3xl text-2xl font-extrabold leading-tight tracking-[-0.045em] text-[#F2F2F7]">
              “{feature.testimonial}”
            </blockquote>
            <p className="mt-4 text-sm font-bold text-[#8E8E9A]">{feature.author}</p>
          </div>
        </div>
      </section>
    </main>
  )
}
