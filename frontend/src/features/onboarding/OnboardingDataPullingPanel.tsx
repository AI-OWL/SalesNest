'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  GitBranch,
  Loader2,
  Package,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbCardShell } from '@/app/onboarding/onboardingBlockTheme';
import type { RagAutofillField } from '@/features/onboarding/rag/onboardingRagApi';
import type { AnalysisPipelinePhase } from '@/features/onboarding/TeamOnboardingAnalysisStep';

const RAG_FIELD_LABELS: Record<string, string> = {
  'company_setup.organization_name': 'Company name',
  'company_setup.industry': 'Industry',
  'company_setup.market_niche': 'Market niche',
  'products.core_product_service': 'Core product or service',
  'products.one_line_pitch': 'One-line pitch',
  'products.key_features_or_differentiators': 'Key features',
  'products.pricing_model': 'Pricing model',
  'products.deal_economics': 'Deal economics',
  'products.top_competitors': 'Top competitors',
  'icp.ideal_customer_profile': 'Ideal customer profile',
  'icp.primary_buyer_persona': 'Buyer persona',
  'icp.primary_buyer_role': 'Buyer role',
  'icp.pain_points': 'Customer pain points',
  'icp.common_objections': 'Common objections',
  'sales_process.sales_motion': 'Sales motion',
  'sales_process.scripts_and_closing': 'Scripts & closing',
  'training.top_performer_description': 'Top performer profile',
  'communication.core_values': 'Core values',
};

const PULL_TOPICS = [
  { icon: Building2, label: 'Company overview' },
  { icon: Package, label: 'Products & pricing' },
  { icon: Target, label: 'Ideal customers' },
  { icon: ShieldAlert, label: 'Objections & competitors' },
  { icon: GitBranch, label: 'Sales process' },
  { icon: Users, label: 'Team & culture' },
] as const;

const PIPELINE_STEPS = ['Read documents', 'Structure profile', 'Score completeness'] as const;

type Props = {
  pipelinePhase: AnalysisPipelinePhase;
  extractionProgress?: number;
  ragFields?: RagAutofillField[];
};

function labelForRagField(field: RagAutofillField): string {
  return RAG_FIELD_LABELS[field.field_key] ?? field.field_key.split('.').pop()?.replace(/_/g, ' ') ?? 'Detail';
}

function formatEta(seconds: number): string {
  if (seconds <= 15) return '~30 sec';
  if (seconds < 60) return `~${seconds} sec`;
  const mins = Math.ceil(seconds / 60);
  return mins === 1 ? '~1 min' : `~${mins} min`;
}

function phaseIndex(phase: AnalysisPipelinePhase): number {
  if (phase === 'saving') return 1;
  if (phase === 'scoring') return 2;
  return 0;
}

function estimateRemainingSeconds(
  phase: AnalysisPipelinePhase,
  extractionProgress: number,
  phaseElapsedSec: number,
): number {
  if (phase === 'extracting') {
    const pct = Math.max(0.08, Math.min(0.95, extractionProgress / 100));
    return Math.max(20, Math.round((1 - pct) * 120));
  }
  if (phase === 'saving') {
    return Math.max(45, Math.round(180 - phaseElapsedSec * 0.85));
  }
  if (phase === 'scoring') {
    return Math.max(8, Math.round(40 - phaseElapsedSec));
  }
  return 90;
}

export function OnboardingDataPullingPanel({
  pipelinePhase = 'extracting',
  extractionProgress = 0,
  ragFields = [],
}: Props) {
  const [topicIndex, setTopicIndex] = useState(0);
  const [phaseElapsedSec, setPhaseElapsedSec] = useState(0);
  const phaseStartedRef = useRef(Date.now());
  const prevPhaseRef = useRef(pipelinePhase);

  useEffect(() => {
    if (prevPhaseRef.current !== pipelinePhase) {
      prevPhaseRef.current = pipelinePhase;
      phaseStartedRef.current = Date.now();
      setPhaseElapsedSec(0);
    }
    const tick = window.setInterval(() => {
      setPhaseElapsedSec(Math.floor((Date.now() - phaseStartedRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [pipelinePhase]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setTopicIndex((i) => (i + 1) % PULL_TOPICS.length);
    }, 2800);
    return () => window.clearInterval(t);
  }, []);

  const pulledFields = useMemo(() => {
    const seen = new Set<string>();
    const items: { id: string; label: string }[] = [];
    for (const field of ragFields) {
      const val = Array.isArray(field.value)
        ? field.value.join(' ')
        : String(field.value ?? '').trim();
      if (!val || field.autofill === 'skip') continue;
      const label = labelForRagField(field);
      const key = `${field.field_key}-${label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ id: field.field_key, label });
    }
    return items.slice(-6);
  }, [ragFields]);

  const activeStep = phaseIndex(pipelinePhase);
  const etaLabel = formatEta(
    estimateRemainingSeconds(pipelinePhase, extractionProgress, phaseElapsedSec),
  );
  const currentTopic = PULL_TOPICS[topicIndex];
  const TopicIcon = currentTopic.icon;

  return (
    <div className={cn(onbCardShell, 'overflow-hidden rounded-2xl bg-[color:var(--s2)]')}>
      <div className="space-y-5 px-5 py-6 sm:px-7 sm:py-7">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
            <div>
              <h3 className="text-[15px] font-semibold text-[color:var(--t1)]">Sit back and relax</h3>
              <p className="text-[13px] text-[color:var(--t2)]">We&apos;ll move you forward when ready.</p>
            </div>
          </div>
          <p className="shrink-0 text-[13px] tabular-nums text-[color:var(--t2)]">
            <span className="text-[color:var(--t3)]">Est. </span>
            <span className="font-medium text-[color:var(--t1)]">{etaLabel}</span>
          </p>
        </div>

        <div className="flex gap-2">
          {PIPELINE_STEPS.map((label, idx) => {
            const done = idx < activeStep;
            const active = idx === activeStep;
            return (
              <div
                key={label}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 py-2',
                  done
                    ? 'border-emerald-500/25 bg-emerald-500/[0.06]'
                    : active
                      ? 'border-[color:var(--line2)] bg-[color:var(--bg)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--bg)]/50 opacity-50',
                )}
              >
                {done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
                ) : active ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
                ) : (
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-[color:var(--line2)]" aria-hidden />
                )}
                <span className="truncate text-[12px] font-medium text-[color:var(--t1)]">{label}</span>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--bg)] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <TopicIcon className="h-4 w-4 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
            <p className="text-[14px] font-medium text-[color:var(--t1)]">
              Pulling: {currentTopic.label}
            </p>
          </div>

          <div className="mt-3 flex min-h-[1.75rem] flex-wrap gap-1.5">
            {pulledFields.length > 0 ? (
              pulledFields.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[12px] text-[color:var(--t1)]"
                >
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" aria-hidden />
                  {item.label}
                </span>
              ))
            ) : (
              <span className="text-[13px] text-[color:var(--t3)]">Scanning your uploads…</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
