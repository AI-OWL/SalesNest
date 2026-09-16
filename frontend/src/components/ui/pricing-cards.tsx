"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, CircleCheck } from "lucide-react"

import { cn } from "@/lib/utils"
import { ANNUAL_DISCOUNT_PCT, LANDING_PLANS } from "@/content/landingPricing"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"

export interface PricingFeature {
  text: string
}

export interface PricingPlan {
  id: string
  name: string
  description: string
  /** Dollars per seat per month. Null = custom. */
  monthlyPerMonth: number | null
  /** Effective dollars per seat per month on annual (10% off). Null = custom. */
  yearlyPerMonth: number | null
  /** Dollars billed once per year, per seat. Null = custom. */
  yearlyBilledPerSeat?: number | null
  features: PricingFeature[]
  button: { text: string; href: string }
  /** Featured plan — teal ring + slight lift */
  featured?: boolean
  badge?: string
}

export interface Pricing2Props {
  id?: string
  className?: string
  heading?: string
  description?: string
  plans?: PricingPlan[]
}

const defaultPlans: PricingPlan[] = LANDING_PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  description: plan.description,
  monthlyPerMonth: plan.monthlyPerSeat,
  yearlyPerMonth: plan.annualPerSeatMonth,
  yearlyBilledPerSeat: plan.annualBilledPerSeat,
  featured: plan.featured,
  badge: plan.badge,
  features: plan.features.map((text) => ({ text })),
  button: { text: plan.cta, href: plan.href },
}))

function formatUsd(n: number) {
  const hasCents = Math.round(n * 100) % 100 !== 0
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })
}

/**
 * Shadcn-style pricing section with canvas particles + grid accents.
 * Styles are scoped to `[data-pricing-cards]` — does not mutate global html/body.
 */
function Pricing2({
  id = "pricing",
  className,
  heading = "Published prices. No setup fee.",
  description = "Every plan includes the full product. You pay per rep, with a 3-seat minimum. Annual prepay is 10% off.",
  plans = defaultPlans,
}: Pricing2Props) {
  const [isYearly, setIsYearly] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    const setSize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect()
      const w = Math.max(1, Math.floor(rect?.width ?? window.innerWidth))
      const h = Math.max(1, Math.floor(rect?.height ?? window.innerHeight))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    setSize()

    type P = { x: number; y: number; v: number; o: number }
    let parts: P[] = []
    let raf = 0

    const make = (): P => ({
      x: Math.random() * (canvas.width / (window.devicePixelRatio || 1)),
      y: Math.random() * (canvas.height / (window.devicePixelRatio || 1)),
      v: Math.random() * 0.22 + 0.06,
      o: Math.random() * 0.22 + 0.08,
    })

    const init = () => {
      parts = []
      const w = canvas.width / (window.devicePixelRatio || 1)
      const h = canvas.height / (window.devicePixelRatio || 1)
      const count = Math.floor((w * h) / 14000)
      for (let i = 0; i < count; i++) parts.push(make())
    }

    const draw = () => {
      const w = canvas.width / (window.devicePixelRatio || 1)
      const h = canvas.height / (window.devicePixelRatio || 1)
      ctx.clearRect(0, 0, w, h)
      parts.forEach((p) => {
        p.y -= p.v
        if (p.y < 0) {
          p.x = Math.random() * w
          p.y = h + Math.random() * 48
          p.v = Math.random() * 0.22 + 0.06
          p.o = Math.random() * 0.22 + 0.08
        }
        // Teal-tinted particles — SalesNest accent
        ctx.fillStyle = `rgba(79,142,247,${p.o})`
        ctx.fillRect(p.x, p.y, 0.8, 2.4)
      })
      raf = requestAnimationFrame(draw)
    }

    const onResize = () => {
      setSize()
      init()
    }

    const ro = new ResizeObserver(onResize)
    ro.observe(canvas.parentElement || document.body)

    init()
    raf = requestAnimationFrame(draw)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section
      id={id}
      data-pricing-cards
      className={cn(
        "relative isolate overflow-hidden bg-[color:var(--cosmos-base)] py-24 text-[color:var(--text)] md:py-32",
        className,
      )}
    >
      {/* Scoped keyframes — never touch global html/body */}
      <style>{`
        [data-pricing-cards] .sn-pr-accent-lines{position:absolute;inset:0;pointer-events:none;opacity:.55}
        [data-pricing-cards] .sn-pr-hline,[data-pricing-cards] .sn-pr-vline{position:absolute;background:var(--border)}
        [data-pricing-cards] .sn-pr-hline{left:0;right:0;height:1px;transform:scaleX(0);transform-origin:50% 50%;animation:sn-pr-drawX .65s cubic-bezier(0.22,1,0.36,1) forwards}
        [data-pricing-cards] .sn-pr-vline{top:0;bottom:0;width:1px;transform:scaleY(0);transform-origin:50% 0%;animation:sn-pr-drawY .72s cubic-bezier(0.22,1,0.36,1) forwards}
        [data-pricing-cards] .sn-pr-hline:nth-child(1){top:18%;animation-delay:.06s}
        [data-pricing-cards] .sn-pr-hline:nth-child(2){top:50%;animation-delay:.14s}
        [data-pricing-cards] .sn-pr-hline:nth-child(3){top:82%;animation-delay:.22s}
        [data-pricing-cards] .sn-pr-vline:nth-child(4){left:18%;animation-delay:.18s}
        [data-pricing-cards] .sn-pr-vline:nth-child(5){left:50%;animation-delay:.26s}
        [data-pricing-cards] .sn-pr-vline:nth-child(6){left:82%;animation-delay:.34s}
        @keyframes sn-pr-drawX{to{transform:scaleX(1)}}
        @keyframes sn-pr-drawY{to{transform:scaleY(1)}}
        [data-pricing-cards] .sn-pr-card-animate{opacity:0;transform:translateY(14px);animation:sn-pr-fadeUp .62s cubic-bezier(0.22,1,0.36,1) .22s forwards}
        @keyframes sn-pr-fadeUp{to{opacity:1;transform:translateY(0)}}
      `}</style>

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_12%,color-mix(in_oklab,var(--brand)_8%,transparent),transparent_58%)]" />

      <div aria-hidden className="sn-pr-accent-lines">
        <div className="sn-pr-hline" />
        <div className="sn-pr-hline" />
        <div className="sn-pr-hline" />
        <div className="sn-pr-vline" />
        <div className="sn-pr-vline" />
        <div className="sn-pr-vline" />
      </div>

      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.35]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-7xl px-6 md:px-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-5 text-center">
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#505058]">
            Pricing
          </span>
          <h2 className="font-display text-pretty text-[clamp(28px,4vw,44px)] font-bold tracking-[-0.035em] text-[color:var(--text)]">
            {heading}
          </h2>
          <p className="max-w-xl text-base text-[color:var(--text-40)] md:text-lg">{description}</p>

          <div className="mt-1 flex items-center gap-3 text-sm text-[color:var(--text-40)] md:text-base">
            <Label htmlFor="sn-pr-billing" className="cursor-pointer text-[color:var(--text-40)]">
              Monthly
            </Label>
            <Switch
              id="sn-pr-billing"
              checked={isYearly}
              onCheckedChange={setIsYearly}
              className="data-[state=checked]:bg-[color:var(--brand)]"
            />
            <Label htmlFor="sn-pr-billing" className="cursor-pointer text-[color:var(--text-40)]">
              Yearly
            </Label>
            <span className="ml-1 hidden rounded-full border border-[color:var(--border)] bg-[color:var(--bg3)] px-2.5 py-0.5 text-[11px] font-medium text-[color:var(--brand)] sm:inline">
              Save {ANNUAL_DISCOUNT_PCT}%
            </span>
          </div>

          <div className="mt-6 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {plans.map((plan, i) => {
              const custom = plan.monthlyPerMonth == null
              const perMonth = isYearly ? plan.yearlyPerMonth : plan.monthlyPerMonth
              const annualTotal = plan.yearlyBilledPerSeat ?? (plan.yearlyPerMonth != null ? plan.yearlyPerMonth * 12 : null)
              const isFeatured = plan.featured

              return (
                <Card
                  key={plan.id}
                  className={cn(
                    "sn-pr-card-animate relative flex w-full flex-col justify-between border text-left",
                    isFeatured
                      ? "border-[color:color-mix(in_oklab,var(--brand)_35%,var(--border))] bg-[color:color-mix(in_oklab,var(--bg2)_82%,transparent)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--brand)_12%,transparent),0_24px_80px_-24px_color-mix(in_oklab,var(--text)_22%,transparent)] backdrop-blur-md md:translate-y-1"
                      : "border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_52%,transparent)] backdrop-blur-md",
                  )}
                  style={{ animationDelay: `${0.22 + i * 0.08}s` }}
                >
                  {plan.badge ? (
                    <div className="absolute right-4 top-4 rounded-full bg-[color:var(--brand)] px-3 py-1 text-[11px] font-bold text-white">
                      {plan.badge}
                    </div>
                  ) : null}

                  <CardHeader className="gap-2 pb-2">
                    <CardTitle className="text-xl font-bold text-[color:var(--text)] md:text-2xl">
                      {plan.name}
                    </CardTitle>
                    <p className="text-sm text-[color:var(--text-40)]">{plan.description}</p>
                    <div className="pt-2">
                      <span className="text-4xl font-extrabold tracking-tight text-[color:var(--text)] md:text-[2.6rem]">
                        {custom || perMonth == null ? "Custom" : formatUsd(perMonth)}
                      </span>
                      {!custom ? (
                        <span className="ml-1 text-base font-medium text-[color:var(--text-40)]">/rep/mo</span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[color:var(--text-40)] md:text-sm">
                      {custom ? (
                        <>Quoted per deal. Typically an annual term.</>
                      ) : isYearly && annualTotal != null ? (
                        <>{formatUsd(annualTotal)} billed once per year, per rep · {ANNUAL_DISCOUNT_PCT}% off</>
                      ) : plan.yearlyPerMonth != null ? (
                        <>Or {formatUsd(plan.yearlyPerMonth)}/rep/mo billed annually — save {ANNUAL_DISCOUNT_PCT}%</>
                      ) : null}
                    </p>
                  </CardHeader>

                  <CardContent className="flex-1">
                    <Separator className="mb-6 bg-[color:var(--border)]" />
                    {plan.id === "growth" || plan.id === "pro" ? (
                      <p className="mb-3 text-sm font-semibold text-[color:var(--text)]">
                        {plan.id === "growth" ? "When call review becomes a habit:" : "When coaching has to happen the same day:"}
                      </p>
                    ) : null}
                    <ul className="space-y-3.5">
                      {plan.features.map((feature, index) => (
                        <li key={index} className="flex items-start gap-2.5 text-sm text-[color:var(--text)] md:text-[15px]">
                          <CircleCheck className="mt-0.5 size-4 shrink-0 text-[color:var(--brand)]" aria-hidden />
                          <span>{feature.text}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>

                  <CardFooter className="mt-auto pt-2">
                    <Button
                      asChild
                      className={cn(
                        "h-11 w-full rounded-xl text-sm font-semibold",
                        isFeatured
                          ? "bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand-hover)]"
                          : "border border-[color:var(--border)] bg-transparent text-[color:var(--text)] hover:bg-[color:var(--bg3)]",
                      )}
                      variant={isFeatured ? "default" : "outline"}
                    >
                      <Link href={plan.button.href} className="inline-flex items-center justify-center gap-2">
                        {plan.button.text}
                        <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              )
            })}
          </div>

          <p className="mt-8 max-w-2xl text-center text-sm text-[color:var(--text-40)]">
            No setup or onboarding fee on any plan. Prices are per rep. Minimum 3 seats.
          </p>
        </div>
      </div>
    </section>
  )
}

export { Pricing2 }
