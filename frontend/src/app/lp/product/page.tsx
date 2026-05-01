import Link from 'next/link'
import { BrainCircuit, Mic2, BarChart3, Library, Plug, Users } from 'lucide-react'

const features = [
  {
    icon: BrainCircuit,
    title: 'Company DNA',
    href: '/lp/product/company-dna',
    body: 'Build a report card from websites, documents, and CRM context so every module is grounded in your actual product and buyers.',
  },
  {
    icon: Library,
    title: 'AI module creation',
    href: '/lp/product/ai-module-builder',
    body: 'Generate onboarding paths, quizzes, objection drills, and coaching prompts for every new hire.',
  },
  {
    icon: Mic2,
    title: 'Voice role-play',
    href: '/lp/product/voice-role-play',
    body: 'Let reps rehearse discovery, objections, and qualification before they touch real pipeline.',
  },
  {
    icon: BarChart3,
    title: 'Manager analytics',
    href: '/lp/product/readiness-analytics',
    body: 'Track readiness, skill gaps, practice activity, and coaching priorities without digging through raw sessions.',
  },
  {
    icon: Plug,
    title: 'CRM context',
    href: '/lp/product/crm-sync',
    body: 'Connect pipeline data so practice reflects real stages, lost reasons, buyers, and call patterns.',
  },
  {
    icon: Users,
    title: 'Team readiness',
    href: '/lp/product/readiness-analytics',
    body: 'See which hires are ready, who needs help, and what training should happen next.',
  },
]

export default function MarketingProductPage() {
  return (
    <div className="px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-4xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Product</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          AI sales training built from your real company context
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          SalesNest helps teams turn Company DNA into modules, voice practice, and manager-ready proof of readiness.
        </p>
      </div>

      <div className="mx-auto mt-14 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, body, href }) => (
          <Link
            key={title}
            href={href}
            className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/45 hover:bg-primary/5"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <h2 className="text-lg font-semibold text-foreground group-hover:text-primary">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            <span className="mt-5 inline-flex text-sm font-semibold text-primary">Explore feature</span>
          </Link>
        ))}
      </div>

      <div className="mx-auto mt-12 flex max-w-4xl justify-center">
        <Link href="/lp/request-demo" className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
          Book a demo
        </Link>
      </div>
    </div>
  )
}
