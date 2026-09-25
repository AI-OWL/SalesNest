'use client'

import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { updateDnaSection } from '@/lib/api/companyDna'
import type { CompanyDnaWire } from '@/types/companyDna'

export type DnaSectionKey = 'competitors' | 'pricing' | 'icp' | 'objections' | 'value_props' | 'all'

type Props = {
  open: boolean
  section: DnaSectionKey
  dna: CompanyDnaWire | null
  onClose: () => void
  onSaved: (dna: CompanyDnaWire) => void
}

const titles: Record<DnaSectionKey, { title: string; sub: string }> = {
  competitors: {
    title: 'Add competitor positioning',
    sub: 'Name, their pitch, and why customers choose you.',
  },
  pricing: {
    title: 'Add your pricing context',
    sub: 'Helps Hatch build sharper price objection scenarios.',
  },
  icp: {
    title: 'Expand your buyer profile',
    sub: 'Role, company size, and pain points.',
  },
  objections: {
    title: 'Add objections your reps face',
    sub: 'Text + how often you hear them.',
  },
  value_props: {
    title: 'Value propositions',
    sub: 'One per line in the textarea.',
  },
  all: {
    title: 'Edit company profile',
    sub: 'Update high level fields.',
  },
}

export function EditSectionModal({ open, section, dna, onClose, onSaved }: Props) {
  const rid = useId()
  const [busy, setBusy] = useState(false)
  const [cName, setCName] = useState('')
  const [cPitch, setCPitch] = useState('')
  const [cDiff, setCDiff] = useState('')
  const [pricing, setPricing] = useState('')
  const [roi, setRoi] = useState('')
  const [buyerRole, setBuyerRole] = useState('')
  const [pain, setPain] = useState('')
  const [objText, setObjText] = useState('')
  const [objFreq, setObjFreq] = useState<'very_common' | 'common' | 'occasional'>('common')
  const [vps, setVps] = useState('')

  useEffect(() => {
    if (!dna || !open) return
    setBuyerRole(dna.icp.buyer_role ?? '')
    setPain((dna.icp.pain_points ?? []).join('\n'))
    setPricing(dna.pricing_context ?? '')
    setVps((dna.value_propositions ?? []).join('\n'))
  }, [dna, open])

  if (!open) return null

  const meta = titles[section]

  async function save() {
    if (!dna) return
    setBusy(true)
    try {
      let content: unknown = {}
      if (section === 'competitors') {
        content = [
          {
            name: cName || 'Competitor',
            positioning: cPitch,
            our_differentiator: cDiff,
            intel_score: 70,
          },
        ]
      } else if (section === 'pricing') {
        content = { pricing_context: [pricing, roi].filter(Boolean).join('\n\n') }
      } else if (section === 'icp') {
        content = {
          buyer_role: buyerRole,
          pain_points: pain
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }
      } else if (section === 'objections') {
        content = [{ text: objText, frequency: objFreq, ai_response: '' }]
      } else if (section === 'value_props') {
        content = vps
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      }
      const r = await updateDnaSection(section === 'value_props' ? 'value_props' : section, content)
      if (r.data) onSaved(r.data)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${rid}-t`}
        className="flex max-h-[90vh] w-full max-w-[480px] flex-col overflow-hidden rounded-xl border border-[rgba(255,255,255,0.11)] bg-[#1C1C1F] shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[rgba(255,255,255,0.06)] px-5 py-4">
          <h2 id={`${rid}-t`} className="text-[15px] font-semibold text-[color:var(--t1)]">
            {meta.title}
          </h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">{meta.sub}</p>
        </div>
        <div className="max-h-[60vh] space-y-3 overflow-y-auto px-5 py-4">
          {section === 'competitors' ? (
            <>
              <input
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                placeholder="Competitor name"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
              />
              <textarea
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                rows={2}
                placeholder="Their main pitch"
                value={cPitch}
                onChange={(e) => setCPitch(e.target.value)}
              />
              <textarea
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                rows={2}
                placeholder="Why customers choose you instead"
                value={cDiff}
                onChange={(e) => setCDiff(e.target.value)}
              />
            </>
          ) : null}
          {section === 'pricing' ? (
            <>
              <textarea
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                rows={3}
                placeholder="What does your product cost?"
                value={pricing}
                onChange={(e) => setPricing(e.target.value)}
              />
              <textarea
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                rows={2}
                placeholder="ROI story"
                value={roi}
                onChange={(e) => setRoi(e.target.value)}
              />
            </>
          ) : null}
          {section === 'icp' ? (
            <>
              <input
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                placeholder="Buyer role"
                value={buyerRole}
                onChange={(e) => setBuyerRole(e.target.value)}
              />
              <textarea
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                rows={4}
                placeholder="Pain points (one per line)"
                value={pain}
                onChange={(e) => setPain(e.target.value)}
              />
            </>
          ) : null}
          {section === 'objections' ? (
            <>
              <input
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                placeholder="Objection text"
                value={objText}
                onChange={(e) => setObjText(e.target.value)}
              />
              <select
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                value={objFreq}
                onChange={(e) => setObjFreq(e.target.value as typeof objFreq)}
              >
                <option value="very_common">Very common</option>
                <option value="common">Common</option>
                <option value="occasional">Occasional</option>
              </select>
            </>
          ) : null}
          {section === 'value_props' ? (
            <textarea
              className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
              rows={5}
              placeholder="One value prop per line"
              value={vps}
              onChange={(e) => setVps(e.target.value)}
            />
          ) : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-[rgba(255,255,255,0.06)] px-5 py-3">
          <button type="button" className="rounded-md border border-[rgba(255,255,255,0.1)] px-3 py-2 text-[12px]" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-md bg-[#4F8EF7] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
            onClick={() => void save()}
          >
            Save and update DNA →
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
