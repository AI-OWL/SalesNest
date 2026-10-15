'use client'

import { useMemo, useState } from 'react'
import { DemoBookingProvider } from '@/components/landing/DemoBookingProvider'
import { MarketingThemeScope } from '@/components/theme/MarketingThemeScope'
import {
  MOCK_VOICE_PRACTICE_SCENARIOS,
  VoicePracticeBuyerPanel,
  VoicePracticeRightPlaceholder,
  type VoicePracticeCallStatus,
} from '@/components/sections/VoicePracticeRightPanels'
import { cn } from '@/lib/utils'

type PreviewMode =
  | 'empty'
  | 'prospect_joined'
  | 'phone_locked'
  | 'ready_to_call'
  | 'on_call'
  | 'quota_used'

const MODE_LABELS: { id: PreviewMode; label: string }[] = [
  { id: 'empty', label: 'No prospect yet' },
  { id: 'prospect_joined', label: 'Prospect joined (preview)' },
  { id: 'phone_locked', label: 'Verify phone' },
  { id: 'ready_to_call', label: 'Ready to call' },
  { id: 'on_call', label: 'On call' },
  { id: 'quota_used', label: 'Quota used' },
]

export function VoicePracticeRightPreview() {
  const [mode, setMode] = useState<PreviewMode>('prospect_joined')
  const [scenarioIndex, setScenarioIndex] = useState(0)
  const [callStatus, setCallStatus] = useState<VoicePracticeCallStatus>('listening')

  const scenario = MOCK_VOICE_PRACTICE_SCENARIOS[scenarioIndex]
  const domainLabel = 'Commercial insurance'

  const panelProps = useMemo(() => {
    switch (mode) {
      case 'empty':
        return null
      case 'prospect_joined':
        return {
          sessionToken: null as string | null,
          gated: false,
          inCall: false,
          statusLabel: 'Preview — hover buyers on the left to switch persona',
          callQuotaUsed: false,
          error: null as string | null,
        }
      case 'phone_locked':
        return {
          sessionToken: null,
          gated: true,
          inCall: false,
          statusLabel: 'Verify your mobile to unlock the call button',
          callQuotaUsed: false,
          error: null,
        }
      case 'ready_to_call':
        return {
          sessionToken: 'mock-session-token',
          gated: false,
          inCall: false,
          statusLabel: 'Line is open — tap Call when you are ready',
          callQuotaUsed: false,
          error: null,
        }
      case 'on_call':
        return {
          sessionToken: 'mock-session-token',
          gated: false,
          inCall: true,
          statusLabel:
            callStatus === 'speaking'
              ? 'Buyer is speaking…'
              : callStatus === 'listening'
                ? 'Listening — your turn'
                : 'Connecting…',
          callQuotaUsed: false,
          error: null,
        }
      case 'quota_used':
        return {
          sessionToken: 'mock-session-token',
          gated: false,
          inCall: false,
          statusLabel: 'Free practice used for this number',
          callQuotaUsed: true,
          error: null,
        }
      default:
        return null
    }
  }, [mode, callStatus])

  return (
    <MarketingThemeScope>
      <DemoBookingProvider>
        <div className="min-h-screen bg-[color:var(--bg)] text-[color:var(--text)]">
          <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10 lg:flex-row lg:items-start">
            <div className="w-full shrink-0 lg:max-w-xs">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-[#4f8ef7]">
                Dev preview
              </p>
              <h1 className="mt-2 text-xl font-semibold tracking-[-0.02em]">Voice practice · right panel</h1>
              <p className="mt-2 text-sm text-[color:var(--text-40)]">
                Mock states for when prospects join the line. Not linked from production nav.
              </p>

              <fieldset className="mt-6 space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-40)]">
                  State
                </legend>
                {MODE_LABELS.map(({ id, label }) => (
                  <label
                    key={id}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                      mode === id
                        ? 'border-[#4f8ef7]/50 bg-[#4f8ef7]/10 text-[color:var(--text)]'
                        : 'border-[color:var(--line2)] text-[color:var(--text-60)]',
                    )}
                  >
                    <input
                      type="radio"
                      name="vp-mode"
                      className="sr-only"
                      checked={mode === id}
                      onChange={() => setMode(id)}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>

              {mode !== 'empty' ? (
                <fieldset className="mt-6 space-y-2">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-40)]">
                    Prospect
                  </legend>
                  {MOCK_VOICE_PRACTICE_SCENARIOS.map((s, i) => (
                    <label
                      key={s.id}
                      className={cn(
                        'flex cursor-pointer flex-col rounded-lg border px-3 py-2 text-sm',
                        scenarioIndex === i
                          ? 'border-[#4f8ef7]/50 bg-[#4f8ef7]/10'
                          : 'border-[color:var(--line2)]',
                      )}
                    >
                      <input
                        type="radio"
                        name="vp-scenario"
                        className="sr-only"
                        checked={scenarioIndex === i}
                        onChange={() => setScenarioIndex(i)}
                      />
                      <span className="font-semibold text-[color:var(--text)]">{s.buyer_name}</span>
                      <span className="text-xs text-[color:var(--text-40)]">{s.label}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}

              {mode === 'on_call' ? (
                <fieldset className="mt-6 space-y-2">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-40)]">
                    Call status
                  </legend>
                  {(['listening', 'speaking', 'thinking'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setCallStatus(s)}
                      className={cn(
                        'block w-full rounded-lg border px-3 py-2 text-left text-sm capitalize',
                        callStatus === s
                          ? 'border-[#4f8ef7]/50 bg-[#4f8ef7]/10'
                          : 'border-[color:var(--line2)]',
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </fieldset>
              ) : null}
            </div>

            <div className="min-h-[32rem] w-full max-w-md flex-1">
              {mode === 'empty' || !panelProps ? (
                <VoicePracticeRightPlaceholder forceVisible />
              ) : (
                <VoicePracticeBuyerPanel
                  forceVisible
                  scenario={scenario}
                  domainLabel={domainLabel}
                  level={callStatus === 'speaking' ? 0.45 : 0.12}
                  showOnSmallScreens
                  onEndCall={() => setMode('ready_to_call')}
                  onStartCall={() => {
                    setMode('on_call')
                    setCallStatus('listening')
                  }}
                  onMic={() =>
                    setCallStatus((c) => (c === 'listening' ? 'speaking' : 'listening'))
                  }
                  status={mode === 'on_call' ? callStatus : 'idle'}
                  {...panelProps}
                />
              )}
            </div>
          </div>
        </div>
      </DemoBookingProvider>
    </MarketingThemeScope>
  )
}
