import Link from 'next/link'
import { BrainCircuit, Mic2, BarChart3, Library, Plug, Users } from 'lucide-react'

const features = [
  {
    icon: BrainCircuit,
    title: 'Company Information',
    href: '/lp/product/company-dna',
    body: 'Build a report card from websites, documents, and CRM context so every module is grounded in your actual product and buyers.',
  },
  {
    icon: Library,
    title: 'Hatch module creation',
    href: '/lp/product/ai-module-builder',
    body: 'Generate onboarding paths, quizzes, objection drills, and coaching prompts for every new hire.',
  },
  {
    icon: Mic2,
    title: 'Voice role play',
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
    <div className="lp-page">
      <header className="lp-page-header">
        <p className="section-eyebrow">Product</p>
        <h1 className="lp-h1">Hatch sales training built from your real company context</h1>
        <p className="lp-lead">
          SalesNest helps teams turn Company Information into modules, voice practice, and manager ready proof of readiness.
        </p>
      </header>

      <div className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {features.map(({ icon: Icon, title, body, href }) => (
          <Link key={title} href={href} className="lp-surface lp-surface-interactive group flex flex-col p-6">
            <div className="lp-icon-tile mb-4">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <h2 className="lp-surface-title">{title}</h2>
            <p className="lp-surface-body flex-1">{body}</p>
            <span className="lp-surface-footer">Explore feature →</span>
          </Link>
        ))}
      </div>

      <div className="mx-auto mt-14 flex max-w-4xl justify-center">
        <Link href="/lp/request-demo" className="lp-cta">
          Book a discovery call
        </Link>
      </div>
    </div>
  )
}
