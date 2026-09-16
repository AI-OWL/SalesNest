'use client';

import { ArrowLeft, AlertTriangle, CheckCircle2, Dna, Layers, ListChecks, Target } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminPill } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type {
  DnaCoverageAreaRow,
  DnaCoveragePayload,
  DnaFixNextItem,
  DnaFreshnessAreaRow,
  DnaFreshnessPayload,
  DnaPerformanceAreaRow,
  DnaPerformancePayload,
  DnaQualityAreaRow,
  DnaQualityPayload,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

export type MatrixQuadrantId = 'thin_drills' | 'operating' | 'blind' | 'shelfware';

export type MatrixSelection =
  | {
      kind: 'area';
      key: string;
      label: string;
      quality: number;
      activation: number;
      quadrantId: MatrixQuadrantId;
      quadrantTitle: string;
      quadrantBlurb: string;
    }
  | {
      kind: 'quadrant';
      quadrantId: MatrixQuadrantId;
      quadrantTitle: string;
      quadrantBlurb: string;
      areas: {
        key: string;
        label: string;
        quality: number;
        activation: number;
      }[];
    };

const QUADRANT_COPY: Record<
  MatrixQuadrantId,
  { meaning: string; action: string; why: string; emptyHint: string }
> = {
  blind: {
    meaning:
      'DNA is weak and training barely uses it. Reps have little grounded content to practice.',
    action: 'Fill Company DNA for these areas first, then publish scenarios or course modules from that DNA.',
    why: 'Blind spots are the highest-risk gaps — coaching and drills will feel generic until DNA exists.',
    emptyHint: 'No areas here — good. Keep filling DNA before you scale training volume.',
  },
  thin_drills: {
    meaning:
      'Training exists, but the underlying DNA is thin. Drills may be ungrounded or outdated.',
    action: 'Strengthen DNA behind these drills (rebuttals, differentiators, pricing figures) so practice matches the field.',
    why: 'Without solid DNA, reps practice weak talk tracks and managers cannot coach from a shared source of truth.',
    emptyHint: 'No thin drills — training and DNA depth are aligned here.',
  },
  shelfware: {
    meaning:
      'DNA is detailed but not activated in courses or scenarios. That work is not reaching reps.',
    action: 'Create Training Hub scenarios or course modules from this DNA so it shows up in practice.',
    why: 'Shelfware DNA is wasted enablement spend — content exists but never gets practiced.',
    emptyHint: 'No shelfware — strong DNA areas are already used in training.',
  },
  operating: {
    meaning:
      'DNA is strong and training actively uses it. This is healthy enablement.',
    action: 'Maintain quality: refresh from CRM sync and field feedback so content stays current.',
    why: 'Operating strength is what you want to protect and replicate across other DNA areas.',
    emptyHint: 'Nothing in operating yet — close blind spots and activate shelfware to get here.',
  },
};

const AREA_COPY: Record<string, { about: string; checklist: string[] }> = {
  product: {
    about: 'Offer narrative, value props, and source material reps use to pitch.',
    checklist: [
      'Write a clear product description (who you help and why)',
      'Add at least 2 concrete value propositions',
      'Keep company name and positioning consistent',
    ],
  },
  objections: {
    about: 'Common pushback and the talk tracks reps should use in response.',
    checklist: [
      'List the top field objections buyers raise',
      'Add a rebuttal / response for each objection',
      'Prioritize objections that show up most in live deals',
    ],
  },
  icp: {
    about: 'Ideal customer profile — buyer role, pains, and goals.',
    checklist: [
      'Define the primary buyer role',
      'Add at least 2 specific pain points',
      'Avoid vague mid-market blurbs — be concrete',
    ],
  },
  competitors: {
    about: 'Who you compete with and how reps differentiate.',
    checklist: [
      'Name top competitors',
      'Add a differentiator for each (how you win)',
      'Refresh when win/loss patterns change',
    ],
  },
  pricing: {
    about: 'Pricing model, deal size context, and how reps discuss cost.',
    checklist: [
      'Document the pricing model',
      'Include real figures (ACV, packages, or ranges)',
      'Avoid “contact us” as the only answer',
    ],
  },
};

const METRIC_LABELS: Record<string, string> = {
  description_chars: 'Pitch length (chars)',
  value_propositions: 'Value props',
  count: 'Items listed',
  with_rebuttals: 'With rebuttals',
  rebuttal_pct: 'Rebuttal coverage',
  buyer_role: 'Buyer role set',
  pain_points: 'Pain points',
  goals: 'Goals',
  has_description: 'ICP description',
  with_differentiators: 'With differentiators',
  differentiator_pct: 'Differentiator coverage',
  pricing_chars: 'Pricing text (chars)',
  has_figures: 'Has price figures',
  deal_size_avg: 'Avg deal size',
};

function qualityTone(label: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (label === 'Detailed') return 'green';
  if (label === 'Basic') return 'amber';
  if (label === 'Thin') return 'red';
  return 'neutral';
}

function perfTone(status: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (status === 'working') return 'green';
  if (status === 'training_gap' || status === 'dna_lag' || status === 'mixed') return 'amber';
  if (status === 'priority_gap') return 'red';
  return 'neutral';
}

function staleTone(status: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (status === 'fresh') return 'green';
  if (status === 'may_be_outdated') return 'amber';
  if (status === 'likely_stale') return 'red';
  return 'neutral';
}

function formatMetricValue(key: string, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (key.endsWith('_pct') || key === 'rebuttal_pct') return `${value}%`;
    return String(value);
  }
  return String(value ?? '—');
}

function diagnosisForArea(
  quadrantId: MatrixQuadrantId,
  qualityLabel: string,
  activation: number,
): string {
  if (quadrantId === 'blind') {
    return `This area is a blind spot — DNA is ${qualityLabel.toLowerCase()} and only ${activation}% activated in training. Fix DNA before scaling drills.`;
  }
  if (quadrantId === 'thin_drills') {
    return `Training is active (${activation}%), but DNA quality is ${qualityLabel.toLowerCase()}. Strengthen source content so drills stay grounded.`;
  }
  if (quadrantId === 'shelfware') {
    return `DNA looks ${qualityLabel.toLowerCase()}, but activation is only ${activation}%. Turn this DNA into scenarios or course modules.`;
  }
  return `This area is operating well — DNA is ${qualityLabel.toLowerCase()} and ${activation}% activated. Keep it fresh.`;
}

function coverageInsight(cov: DnaCoverageAreaRow | null, activation: number): string {
  if (!cov) {
    return activation < 50
      ? 'No coverage map yet — publish a course or create scenarios from this DNA to activate it.'
      : 'Coverage counts are limited; activation is estimated from completeness.';
  }
  const trained = cov.courses + cov.scenarios + cov.voice_prompts;
  if (cov.dna_items === 0) {
    return 'No DNA items tagged for this area yet — fill Company DNA first.';
  }
  if (trained === 0) {
    return `${cov.dna_items} DNA item${cov.dna_items === 1 ? '' : 's'} exist, but none are used in courses, scenarios, or voice yet.`;
  }
  if (cov.unused_items != null && cov.unused_items > 0) {
    return `${trained} delivery assets vs ${cov.dna_items} DNA items — ${cov.unused_items} still unused in training.`;
  }
  return `${trained} delivery assets mapped from ${cov.dna_items} DNA item${cov.dna_items === 1 ? '' : 's'}.`;
}

function freshnessLabel(row: DnaFreshnessAreaRow | null): string | null {
  if (!row) return null;
  if (row.days_since_update == null) {
    return row.source ? `Source: ${row.source}` : null;
  }
  if (row.days_since_update === 0) return `Updated today · ${row.source}`;
  if (row.days_since_update === 1) return `Updated yesterday · ${row.source}`;
  return `Updated ${row.days_since_update}d ago · ${row.source}`;
}

function MetricTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
        {label}
      </p>
      <p className="mt-1 text-[20px] font-semibold tabular-nums leading-none tracking-[-0.02em] text-[color:var(--t1)]">
        {value}
      </p>
      {hint ? <p className="mt-1 text-[11px] leading-snug text-[color:var(--t2)]">{hint}</p> : null}
    </div>
  );
}

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof ListChecks;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
      <div className="mb-3 flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
        <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</h3>
      </div>
      {children}
    </section>
  );
}

function AreaDetailBody({
  keyName,
  label,
  quality,
  activation,
  qualityArea,
  coverageArea,
  freshnessArea,
  performanceArea,
  fixNext,
  quadrantId,
}: {
  keyName: string;
  label: string;
  quality: number;
  activation: number;
  qualityArea: DnaQualityAreaRow | null;
  coverageArea: DnaCoverageAreaRow | null;
  freshnessArea: DnaFreshnessAreaRow | null;
  performanceArea: DnaPerformanceAreaRow | null;
  fixNext: DnaFixNextItem[];
  quadrantId: MatrixQuadrantId;
}) {
  const copy = AREA_COPY[keyName];
  const qLabel = qualityArea?.quality_label ?? 'Unknown';
  const relatedFixes = fixNext.filter(
    (f) =>
      f.area.toLowerCase() === keyName.toLowerCase() ||
      f.area.toLowerCase() === label.toLowerCase() ||
      f.title.toLowerCase().includes(label.toLowerCase()),
  );
  const metricEntries = Object.entries(qualityArea?.metrics ?? {}).filter(
    ([, v]) => v != null && v !== '',
  );
  const fresh = freshnessLabel(freshnessArea);

  return (
    <div className="space-y-4">
      <section
        className={cn(
          'rounded-[12px] border px-4 py-3.5',
          quadrantId === 'operating'
            ? 'border-[color:color-mix(in_oklab,var(--g)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--gt)_40%,var(--s3))]'
            : quadrantId === 'blind' || quadrantId === 'thin_drills'
              ? 'border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--at)_35%,var(--s3))]'
              : 'border-[color:var(--line2)] bg-[color:var(--s2)]/25',
        )}
      >
        <div className="flex items-start gap-2">
          {quadrantId === 'operating' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[color:var(--a)]" aria-hidden />
          )}
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
              Diagnosis · {QUADRANT_COPY[quadrantId].meaning.split('.')[0]}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t1)]">
              {diagnosisForArea(quadrantId, qLabel, activation)}
            </p>
            {qualityArea?.detail ? (
              <p className="mt-1.5 text-[12.5px] text-[color:var(--t2)]">{qualityArea.detail}</p>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <MetricTile
          label="DNA quality"
          value={`${quality}%`}
          hint={`${qLabel} · depth of content`}
        />
        <MetricTile
          label="Completeness"
          value={
            qualityArea?.completeness_pct != null ? `${qualityArea.completeness_pct}%` : '—'
          }
          hint="Fields filled in Company DNA"
        />
        <MetricTile
          label="Training activation"
          value={`${activation}%`}
          hint={
            activation >= 50
              ? 'Used in courses / scenarios'
              : 'Low usage in training delivery'
          }
        />
        <MetricTile
          label="Priority"
          value={
            quadrantId === 'blind'
              ? 'High'
              : quadrantId === 'thin_drills' || quadrantId === 'shelfware'
                ? 'Medium'
                : 'Maintain'
          }
          hint={QUADRANT_COPY[quadrantId].why}
        />
      </div>

      <SectionCard icon={Target} title="What to do next">
        <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">
          {QUADRANT_COPY[quadrantId].action}
        </p>
        {relatedFixes.length > 0 ? (
          <ol className="mt-3 space-y-2">
            {relatedFixes.map((item, i) => (
              <li
                key={`${item.title}-${i}`}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-semibold text-[color:var(--blue)]">
                    {i + 1}
                  </span>
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                  <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                    {item.kind === 'quality' ? 'Quality' : 'Completeness'}
                  </span>
                </div>
                <p className="mt-1.5 pl-7 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
                  {item.detail}
                </p>
              </li>
            ))}
          </ol>
        ) : copy?.checklist ? (
          <ul className="mt-3 space-y-2">
            {copy.checklist.map((step) => (
              <li
                key={step}
                className="flex gap-2 text-[12.5px] leading-relaxed text-[color:var(--t1)]"
              >
                <CheckCircle2
                  className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]"
                  aria-hidden
                />
                {step}
              </li>
            ))}
          </ul>
        ) : null}
      </SectionCard>

      <SectionCard icon={ListChecks} title="Score breakdown">
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t2)]">Quality</span>
              <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                {quality}%
              </span>
            </div>
            <ProgressBar value={quality} tone={qualityTone(qLabel)} size="md" />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t2)]">Completeness</span>
              <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                {qualityArea?.completeness_pct ?? 0}%
              </span>
            </div>
            <ProgressBar
              value={qualityArea?.completeness_pct ?? 0}
              tone={
                (qualityArea?.completeness_pct ?? 0) >= 80
                  ? 'green'
                  : (qualityArea?.completeness_pct ?? 0) >= 50
                    ? 'amber'
                    : 'red'
              }
              size="sm"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t2)]">Activation</span>
              <span className="text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                {activation}%
              </span>
            </div>
            <ProgressBar
              value={activation}
              tone={activation >= 50 ? 'green' : 'amber'}
              size="sm"
            />
          </div>
        </div>

        {metricEntries.length > 0 ? (
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {metricEntries.map(([k, v]) => (
              <div
                key={k}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2.5"
              >
                <dt className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
                  {METRIC_LABELS[k] ?? k.replace(/_/g, ' ')}
                </dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {formatMetricValue(k, v)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </SectionCard>

      <SectionCard icon={Layers} title="Training coverage">
        <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">
          {coverageInsight(coverageArea, activation)}
        </p>
        {coverageArea ? (
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'DNA items', value: coverageArea.dna_items },
              { label: 'Courses', value: coverageArea.courses },
              { label: 'Scenarios', value: coverageArea.scenarios },
              { label: 'Voice', value: coverageArea.voice_prompts },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2.5"
              >
                <dt className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
                  {row.label}
                </dt>
                <dd className="mt-1 text-[16px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </SectionCard>

      {performanceArea && performanceArea.session_count > 0 ? (
        <SectionCard icon={Target} title="Rep performance signal">
          <div className="flex flex-wrap items-center gap-2">
            <AdminPill tone={perfTone(performanceArea.status)}>
              {performanceArea.status_label}
            </AdminPill>
            <span className="text-[12.5px] tabular-nums text-[color:var(--t2)]">
              {performanceArea.session_count} session
              {performanceArea.session_count === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <MetricTile label="DNA score" value={`${performanceArea.dna_score}%`} />
            <MetricTile
              label="Team avg"
              value={
                performanceArea.team_avg_score == null
                  ? '—'
                  : String(Math.round(performanceArea.team_avg_score))
              }
              hint="Avg practice score for this focus"
            />
          </div>
        </SectionCard>
      ) : null}

      {(fresh || freshnessArea?.stale_status) && (
        <p className="text-[12px] text-[color:var(--t2)]">
          {freshnessArea?.stale_status ? (
            <ToneChip tone={staleTone(freshnessArea.stale_status)}>
              {freshnessArea.stale_status === 'fresh'
                ? 'Fresh'
                : freshnessArea.stale_status === 'may_be_outdated'
                  ? 'May be outdated'
                  : freshnessArea.stale_status === 'likely_stale'
                    ? 'Likely stale'
                    : 'Freshness unknown'}
            </ToneChip>
          ) : null}
          {fresh ? <span className="ml-2">{fresh}</span> : null}
        </p>
      )}
    </div>
  );
}

type Props = {
  selection: MatrixSelection | null;
  quality: DnaQualityPayload;
  coverage: DnaCoveragePayload | null;
  freshness?: DnaFreshnessPayload | null;
  performance?: DnaPerformancePayload | null;
  onClose: () => void;
  onSelectArea?: (areaKey: string) => void;
  onBack?: (() => void) | null;
};

export function DnaMatrixAreaDetailDialog({
  selection,
  quality,
  coverage,
  freshness = null,
  performance = null,
  onClose,
  onSelectArea,
  onBack,
}: Props) {
  const open = selection != null;
  const showBack = Boolean(onBack) && selection?.kind === 'area';

  const title =
    selection == null
      ? 'Matrix detail'
      : selection.kind === 'area'
        ? selection.label
        : selection.quadrantTitle;

  const description =
    selection == null
      ? ''
      : selection.kind === 'area'
        ? (AREA_COPY[selection.key]?.about ??
          quality.areas.find((a) => a.key === selection.key)?.detail ??
          'DNA area in the enablement investment matrix.')
        : QUADRANT_COPY[selection.quadrantId].meaning;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="flex max-h-[min(90vh,860px)] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden border-[color:var(--line2)] bg-[color:var(--s1)] p-0 sm:max-w-lg"
        overlayClassName="bg-black/60 backdrop-blur-md"
      >
        {selection ? (
          <>
            <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-5 sm:px-6">
              {showBack ? (
                <button
                  type="button"
                  onClick={onBack ?? undefined}
                  className="mb-3 inline-flex items-center gap-1.5 rounded-md text-[12.5px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:color-mix(in_oklab,var(--blue)_80%,var(--t1))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  Back to {selection.kind === 'area' ? selection.quadrantTitle : 'list'}
                </button>
              ) : null}
              <DialogHeader className="space-y-3 text-left">
                <div className="flex items-start gap-3 pr-8">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--bt)]">
                    <Dna className="size-5 text-[color:var(--blue)]" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                      {title}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                      {description}
                    </DialogDescription>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {selection.kind === 'area' ? (
                        <>
                          <AdminPill tone="info">{selection.quadrantTitle}</AdminPill>
                          {(() => {
                            const qa = quality.areas.find((a) => a.key === selection.key);
                            return qa ? (
                              <ToneChip tone={qualityTone(qa.quality_label)}>
                                {qa.quality_label}
                              </ToneChip>
                            ) : null;
                          })()}
                        </>
                      ) : (
                        <>
                          <AdminPill tone="info">
                            {selection.areas.length} area
                            {selection.areas.length === 1 ? '' : 's'}
                          </AdminPill>
                          <AdminPill
                            tone={
                              selection.quadrantId === 'operating'
                                ? 'green'
                                : selection.quadrantId === 'blind'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {selection.quadrantId === 'operating'
                              ? 'Healthy'
                              : selection.quadrantId === 'blind'
                                ? 'High priority'
                                : 'Needs action'}
                          </AdminPill>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </DialogHeader>
            </div>

            <div className="sn-scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 py-5 sm:px-6">
              <div className="space-y-4 pb-1">
                {selection.kind === 'area' ? (
                  <AreaDetailBody
                    keyName={selection.key}
                    label={selection.label}
                    quality={selection.quality}
                    activation={selection.activation}
                    qualityArea={quality.areas.find((a) => a.key === selection.key) ?? null}
                    coverageArea={coverage?.areas.find((c) => c.key === selection.key) ?? null}
                    freshnessArea={
                      freshness?.areas.find((f) => f.key === selection.key) ?? null
                    }
                    performanceArea={
                      performance?.areas.find((p) => p.key === selection.key) ?? null
                    }
                    fixNext={quality.fix_next}
                    quadrantId={selection.quadrantId}
                  />
                ) : (
                  <>
                    <section
                      className={cn(
                        'rounded-[12px] border px-4 py-3.5',
                        selection.quadrantId === 'operating'
                          ? 'border-[color:color-mix(in_oklab,var(--g)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--gt)_40%,var(--s3))]'
                          : 'border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--at)_35%,var(--s3))]',
                      )}
                    >
                      <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
                        What this means
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t1)]">
                        {QUADRANT_COPY[selection.quadrantId].meaning}
                      </p>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
                        {QUADRANT_COPY[selection.quadrantId].why}
                      </p>
                    </section>

                    <SectionCard icon={ListChecks} title="Recommended action">
                      <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">
                        {QUADRANT_COPY[selection.quadrantId].action}
                      </p>
                    </SectionCard>

                    {selection.areas.length === 0 ? (
                      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {QUADRANT_COPY[selection.quadrantId].emptyHint}
                      </p>
                    ) : (
                      <div>
                        <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
                          Areas in this quadrant
                        </p>
                        <ul className="space-y-3">
                          {selection.areas.map((area) => {
                            const qa = quality.areas.find((a) => a.key === area.key) ?? null;
                            const cov =
                              coverage?.areas.find((c) => c.key === area.key) ?? null;
                            const areaFixes = quality.fix_next.filter(
                              (f) =>
                                f.area.toLowerCase() === area.key.toLowerCase() ||
                                f.title.toLowerCase().includes(area.label.toLowerCase()),
                            );
                            return (
                              <li key={area.key}>
                                <button
                                  type="button"
                                  onClick={() => onSelectArea?.(area.key)}
                                  className={cn(
                                    ENTERPRISE_SURFACE_STATIC,
                                    'w-full p-4 text-left transition-colors sm:p-5',
                                    'hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]',
                                  )}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[14px] font-semibold text-[color:var(--t1)]">
                                      {area.label}
                                    </p>
                                    {qa ? (
                                      <ToneChip tone={qualityTone(qa.quality_label)}>
                                        {qa.quality_label}
                                      </ToneChip>
                                    ) : null}
                                  </div>
                                  <p className="mt-1 text-[12.5px] leading-snug text-[color:var(--t2)]">
                                    {qa?.detail ||
                                      AREA_COPY[area.key]?.about ||
                                      'Open for full breakdown'}
                                  </p>
                                  <div className="mt-3 grid grid-cols-3 gap-2">
                                    <div>
                                      <p className="text-[11px] text-[color:var(--t2)]">Quality</p>
                                      <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                                        {area.quality}%
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[11px] text-[color:var(--t2)]">Complete</p>
                                      <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                                        {qa?.completeness_pct ?? '—'}
                                        {qa ? '%' : ''}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[11px] text-[color:var(--t2)]">Activation</p>
                                      <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                                        {area.activation}%
                                      </p>
                                    </div>
                                  </div>
                                  {cov ? (
                                    <p className="mt-2 text-[12px] text-[color:var(--t2)]">
                                      {cov.dna_items} DNA · {cov.courses} courses · {cov.scenarios}{' '}
                                      scenarios
                                    </p>
                                  ) : null}
                                  {areaFixes[0] ? (
                                    <p className="mt-2 text-[12.5px] font-medium text-[color:var(--t1)]">
                                      Next: {areaFixes[0].title}
                                    </p>
                                  ) : null}
                                  <p className="mt-3 text-[12px] font-semibold text-[color:var(--blue)]">
                                    View full detail →
                                  </p>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** @deprecated alias kept for older imports */
export type MatrixAreaSelection = Extract<MatrixSelection, { kind: 'area' }>;
