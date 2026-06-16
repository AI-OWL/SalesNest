'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, Loader2, Target, Zap } from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { Button } from '@/components/ui/button'
import {
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'
import { savePersonalSetup } from '@/features/invitations/api'

const PERSONAL_GOALS = [
  'Close more deals',
  'Improve cold calling skills',
  'Handle objections better',
  'Build stronger client relationships',
  'Increase average deal size',
  'Shorten sales cycle',
  'Improve discovery calls',
  'Master product demos',
]

const FOCUS_AREAS = [
  'Prospecting',
  'Discovery & Qualification',
  'Product Knowledge',
  'Objection Handling',
  'Negotiation',
  'Closing Techniques',
  'Follow-up & Nurturing',
  'Presentation Skills',
]

const DESIRED_OUTCOMES = [
  'Hit quota consistently',
  'Get promoted to senior rep',
  'Build a reliable pipeline',
  'Earn top performer status',
  'Develop my own sales playbook',
  'Improve win rate',
  'Reduce ramp-up time',
  'Become a team mentor',
]

const STEPS = [
  {
    title: 'Personal goals',
    description: 'What do you want to achieve in the next few months?',
    key: 'personal_goals' as const,
    options: PERSONAL_GOALS,
  },
  {
    title: 'Focus areas',
    description: 'Where should your coach spend the most time with you?',
    key: 'focus_areas' as const,
    options: FOCUS_AREAS,
  },
  {
    title: 'Desired outcomes',
    description: 'What does success look like for you on this team?',
    key: 'desired_outcomes' as const,
    options: DESIRED_OUTCOMES,
  },
]

function OptionGrid({
  options,
  selected,
  onChange,
}: {
  options: string[]
  selected: string[]
  onChange: (selected: string[]) => void
}) {
  const toggle = (option: string) => {
    if (selected.includes(option)) {
      onChange(selected.filter((s) => s !== option))
    } else {
      onChange([...selected, option])
    }
  }

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {options.map((option) => {
        const isSelected = selected.includes(option)
        return (
          <button
            key={option}
            type="button"
            onClick={() => toggle(option)}
            className={cn(
              'group flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-[13px] leading-snug transition-all duration-150',
              isSelected
                ? 'border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--t1)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_20%,transparent)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:bg-[color:var(--s3)]',
            )}
          >
            <span
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                isSelected
                  ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                  : 'border-[color:var(--line2)] bg-[color:var(--s1)] group-hover:border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))]',
              )}
              aria-hidden
            >
              {isSelected ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
            <span className="min-w-0 flex-1">{option}</span>
          </button>
        )
      })}
    </div>
  )
}

function PersonalSetupContent() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [selections, setSelections] = useState<Record<string, string[]>>({
    personal_goals: [],
    focus_areas: [],
    desired_outcomes: [],
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentStep = STEPS[step]
  const isLast = step === STEPS.length - 1
  const selectedCount = selections[currentStep.key].length
  const canContinue = selectedCount > 0 && !submitting

  const handleNext = async () => {
    if (isLast) {
      setSubmitting(true)
      setError(null)
      const result = await savePersonalSetup({
        personal_goals: selections.personal_goals,
        focus_areas: selections.focus_areas,
        desired_outcomes: selections.desired_outcomes,
      })

      if (result.error) {
        setError(result.error)
        setSubmitting(false)
        return
      }

      router.push('/home')
    } else {
      setStep(step + 1)
    }
  }

  return (
    <div
      className={cn(
        'relative flex min-h-[100dvh] flex-col bg-[color:var(--bg)]',
        ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,color-mix(in_oklab,var(--blue)_18%,transparent),transparent)]"
        aria-hidden
      />

      <header className="relative z-10 border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--bg)_88%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--blue)] shadow-[0_2px_12px_color-mix(in_oklab,var(--blue)_40%,transparent)]">
              <Zap className="size-4 text-white" aria-hidden />
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              SalesNest
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
            <span className="rounded-full bg-[color:var(--blue)] px-2.5 py-1 text-[10px] font-semibold text-white">
              Step 2
            </span>
            <span className="hidden sm:inline">of 2</span>
            <span className="hidden h-3 w-px bg-[color:var(--line2)] sm:inline" aria-hidden />
            <span className="hidden sm:inline">Your goals</span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pb-32 pt-8 sm:px-8 sm:pt-10">
        <div className="text-center">
          <span className="mx-auto mb-4 flex size-11 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]">
            <Target className="size-5" aria-hidden />
          </span>
          <h1 className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t1)] sm:text-[28px]">
            Tell us about your goals
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">
            A quick setup so your AI coach can personalize practice and feedback to what matters
            most to you.
          </p>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-[11px] font-semibold transition-colors',
                  i < step
                    ? 'bg-[#30d158] text-white'
                    : i === step
                      ? 'bg-[color:var(--blue)] text-white'
                      : 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t3)]',
                )}
                aria-hidden
              >
                {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {i < STEPS.length - 1 ? (
                <span
                  className={cn(
                    'h-px w-6 sm:w-10',
                    i < step ? 'bg-[#30d158]' : 'bg-[color:var(--line2)]',
                  )}
                  aria-hidden
                />
              ) : null}
            </div>
          ))}
        </div>

        <div className={cn(ENTERPRISE_SURFACE_PANEL, 'mt-8 p-5 sm:p-6')}>
          <div className="mb-5 border-b border-[color:var(--line2)] pb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              {currentStep.title}
            </p>
            <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
              {currentStep.description}
            </h2>
            <p className="mt-2 text-[12px] text-[color:var(--t3)]">
              Select all that apply · {selectedCount} selected
            </p>
          </div>

          <OptionGrid
            options={currentStep.options}
            selected={selections[currentStep.key]}
            onChange={(selected) =>
              setSelections({ ...selections, [currentStep.key]: selected })
            }
          />

          {error ? (
            <p className="mt-4 rounded-lg border border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] px-3 py-2 text-[13px] text-[#ff6b6b]">
              {error}
            </p>
          ) : null}
        </div>

        <p className="mt-5 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
          You can update these preferences later from your profile settings.
        </p>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--bg)_92%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Button
            type="button"
            variant="ghost"
            disabled={step === 0 || submitting}
            onClick={() => setStep(step - 1)}
            className="h-10 gap-1.5 px-3 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back
          </Button>
          <Button
            type="button"
            disabled={!canContinue}
            onClick={() => void handleNext()}
            className="h-11 min-w-[160px] gap-2 rounded-xl border-0 bg-[color:var(--blue)] px-5 text-[14px] font-semibold text-white shadow-[0_4px_20px_color-mix(in_oklab,var(--blue)_35%,transparent)] hover:opacity-95 disabled:opacity-40"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Saving…
              </>
            ) : isLast ? (
              <>
                Finish setup
                <ArrowRight className="size-4" aria-hidden />
              </>
            ) : (
              <>
                Continue
                <ArrowRight className="size-4" aria-hidden />
              </>
            )}
          </Button>
        </div>
      </footer>
    </div>
  )
}

export default function PersonalSetupPage() {
  return (
    <ProtectedRoute>
      <PersonalSetupContent />
    </ProtectedRoute>
  )
}
