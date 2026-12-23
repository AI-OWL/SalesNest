'use client'

import type { CompanyDnaWire } from '@/types/companyDna'
import { cn } from '@/lib/utils'

type Coverage = 'Ready' | 'Partial' | 'Missing'

const MODULES: { title: string; status: (dna: CompanyDnaWire | undefined) => Coverage }[] = [
  {
    title: 'Company Knowledge',
    status: (dna) => (dna?.company_name && dna.product_description ? 'Ready' : dna?.company_name ? 'Partial' : 'Missing'),
  },
  {
    title: 'Understanding Your Prospect',
    status: (dna) => (dna?.icp?.description || dna?.icp?.buyer_role ? 'Ready' : 'Missing'),
  },
  {
    title: 'Understanding Your Role & Impact',
    status: (dna) => (dna?.winning_patterns ? 'Partial' : 'Missing'),
  },
  { title: 'Your Pitch', status: (dna) => ((dna?.value_propositions?.length ?? 0) > 0 ? 'Ready' : 'Missing') },
  { title: 'Discovery Questions', status: () => 'Partial' },
  {
    title: 'Objection Handling',
    status: (dna) => ((dna?.objections?.length ?? 0) > 0 ? 'Ready' : 'Missing'),
  },
  { title: 'Closing Techniques', status: () => 'Partial' },
  { title: 'Follow-Up Techniques', status: () => 'Partial' },
  {
    title: 'Solutions You Provide',
    status: (dna) => (dna?.product_description ? 'Ready' : 'Missing'),
  },
  { title: 'Leaving Voicemails', status: () => 'Partial' },
  { title: 'Mindset & Performance', status: () => 'Partial' },
  { title: 'Communication & Professionalism', status: () => 'Partial' },
  {
    title: 'Industry Terminology',
    status: (dna) => (dna?.industry ? 'Partial' : 'Missing'),
  },
  { title: 'Advanced Sales Conversations', status: () => 'Partial' },
]

function tone(status: Coverage) {
  if (status === 'Ready') return 'text-[color:var(--g)]'
  if (status === 'Partial') return 'text-[color:var(--a)]'
  return 'text-[color:var(--t3)]'
}

export function TrainingReadinessCard({ dna }: { dna?: CompanyDnaWire }) {
  const rows = MODULES.map((mod) => ({ title: mod.title, status: mod.status(dna) }))
  const ready = rows.filter((row) => row.status === 'Ready').length
  return (
    <section className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[color:var(--t1)]">Training readiness</p>
          <p className="mt-1 text-sm text-[color:var(--t2)]">
            Coverage reflects Company Information already on file. Missing company policy stays unwritten until someone confirms it.
          </p>
        </div>
        <p className="shrink-0 text-sm tabular-nums text-[color:var(--t2)]">{ready}/14 ready</p>
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.title} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-[color:var(--t1)]">{row.title}</span>
            <span className={cn('text-xs font-medium', tone(row.status))}>{row.status}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
