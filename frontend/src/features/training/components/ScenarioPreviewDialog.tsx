'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  Briefcase,
  Car,
  Clock,
  Coffee,
  Dumbbell,
  Flame,
  Home,
  Loader2,
  Mic,
  PhoneIncoming,
  PhoneOutgoing,
  Plane,
  Sparkles,
  UserPlus,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CallDifficulty,
  CallScope,
  CallSituation,
  CustomerGender,
  CustomerMood,
  CustomerPersonality,
  PlaygroundScenario,
  ScenarioCallSetup,
} from '@/features/playground/api';
import type { AdminAssignedScenarioAssignee } from '@/features/hatch-admin/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  TRAINING_DISC_CHIP_CLASS,
  TRAINING_DISC_RING_CLASS,
} from '@/features/training/trainingHubUi';

type ScenarioPreviewDialogProps = {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: (setup: ScenarioCallSetup) => Promise<void>;
  starting: boolean;
  defaultCallDirection?: 'inbound' | 'outbound';
  onAssign?: () => void;
  /** Org scenario assignees; null hides the section (catalog cards). */
  assignees?: AdminAssignedScenarioAssignee[] | null;
};

const DISC_STYLE: Record<string, { label: string; chip: string; ring: string }> = {
  D: { label: 'Direct', chip: TRAINING_DISC_CHIP_CLASS.D, ring: TRAINING_DISC_RING_CLASS.D },
  I: { label: 'Expressive', chip: TRAINING_DISC_CHIP_CLASS.I, ring: TRAINING_DISC_RING_CLASS.I },
  S: { label: 'Steady', chip: TRAINING_DISC_CHIP_CLASS.S, ring: TRAINING_DISC_RING_CLASS.S },
  C: { label: 'Analytical', chip: TRAINING_DISC_CHIP_CLASS.C, ring: TRAINING_DISC_RING_CLASS.C },
};

const SITUATION_MODES: ReadonlyArray<{
  id: CallSituation;
  label: string;
  hint: string;
  icon: typeof Briefcase;
}> = [
  { id: 'at_work', label: 'At work', hint: 'Office & desk', icon: Briefcase },
  { id: 'driving', label: 'Driving', hint: 'Car speakerphone', icon: Car },
  { id: 'rushed', label: 'Rushed', hint: 'Between meetings', icon: Flame },
  { id: 'coffee_shop', label: 'Coffee shop', hint: 'Cafe & espresso', icon: Coffee },
  { id: 'airport', label: 'Airport', hint: 'Terminal & gate', icon: Plane },
  { id: 'at_home', label: 'At home', hint: 'Relaxed setting', icon: Home },
  { id: 'gym', label: 'Gym', hint: 'Mid-workout', icon: Dumbbell },
  { id: 'quiet', label: 'Quiet', hint: 'Focused room', icon: VolumeX },
];

const DIFFICULTIES: ReadonlyArray<{
  id: CallDifficulty;
  label: string;
  hint: string;
}> = [
  { id: 'easy', label: 'Easy', hint: 'Receptive buyer' },
  { id: 'medium', label: 'Medium', hint: 'Everyday objections' },
  { id: 'hard', label: 'Hard', hint: 'Skeptical & layered' },
  { id: 'hardcore', label: 'Hardcore', hint: 'Short fuse, brutal' },
];

const PERSONALITIES: ReadonlyArray<{
  id: CustomerPersonality;
  label: string;
  hint: string;
}> = [
  { id: 'kind', label: 'Kind', hint: 'Warm & polite tone' },
  { id: 'generic', label: 'Generic', hint: 'Everyday pragmatic' },
  { id: 'introvert', label: 'Introvert', hint: 'Quiet, brief, guarded' },
  { id: 'aggressive', label: 'Aggressive', hint: 'Blunt, hangs up fast' },
  { id: 'analytical', label: 'Analytical', hint: 'Wants data & ROI' },
  { id: 'skeptical', label: 'Skeptical', hint: 'Doubts sales claims' },
  { id: 'time_pressed', label: 'Time-pressed', hint: 'Bottom line only' },
  { id: 'price_sensitive', label: 'Price-sensitive', hint: 'Cost & budget first' },
];

const MOODS: ReadonlyArray<{ id: CustomerMood; label: string }> = [
  { id: 'calm', label: 'Calm' },
  { id: 'curious', label: 'Curious' },
  { id: 'guarded', label: 'Guarded' },
  { id: 'rushed', label: 'Rushed' },
  { id: 'distracted', label: 'Distracted' },
  { id: 'stressed', label: 'Stressed' },
  { id: 'annoyed', label: 'Annoyed' },
];

const GENDERS: ReadonlyArray<{ id: CustomerGender; label: string }> = [
  { id: 'neutral', label: 'Any / Auto' },
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
];

const CALL_SCOPES: ReadonlyArray<{
  id: CallScope;
  label: string;
  hint: string;
}> = [
  { id: 'full_call', label: 'Full call', hint: 'Greeting, discovery, objections to close' },
  { id: 'direct_scenario', label: 'Direct scenario', hint: 'Skip small talk, open on the core conflict' },
];

function displayTitle(title: string): string {
  return title
    .replace(/\s*[—–-]\s*/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function displayText(value: string): string {
  return value
    .replace(/\s*[—–-]\s*/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function displayTag(tag: string): string {
  return tag
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function buyerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'B') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function assigneeLabel(assignee: AdminAssignedScenarioAssignee): string {
  return assignee.full_name?.trim() || assignee.email?.trim() || 'Teammate';
}

function Panel({
  icon: Icon,
  title,
  accent = 'blue',
  children,
  className,
}: {
  icon: typeof UserRound;
  title: string;
  accent?: 'blue' | 'violet' | 'amber';
  children: ReactNode;
  className?: string;
}) {
  const accentMap = {
    blue: {
      icon: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]',
      shell: 'bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))]',
    },
    violet: {
      icon: 'bg-violet-500/15 text-violet-300',
      shell: 'bg-[color:color-mix(in_oklab,violet_8%,var(--s3))]',
    },
    amber: {
      icon: 'bg-amber-500/15 text-amber-300',
      shell: 'bg-[color:color-mix(in_oklab,amber_8%,var(--s3))]',
    },
  }[accent];

  return (
    <section className={cn('rounded-xl', accentMap.shell, className)}>
      <div className="px-4 py-4">
        <div className="mb-3 flex items-center gap-2.5">
          <span className={cn('flex size-8 items-center justify-center rounded-lg', accentMap.icon)}>
            <Icon className="size-4" aria-hidden />
          </span>
          <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t1)]">
            {title}
          </h3>
        </div>
        {children}
      </div>
    </section>
  );
}

export function ScenarioPreviewDialog({
  scenario,
  open,
  onOpenChange,
  onStart,
  starting,
  defaultCallDirection = 'outbound',
  onAssign,
  assignees = null,
}: ScenarioPreviewDialogProps) {
  const [situation, setSituation] = useState<CallSituation>('at_work');
  const [difficulty, setDifficulty] = useState<CallDifficulty>('medium');
  const [personality, setPersonality] = useState<CustomerPersonality>('generic');
  const [mood, setMood] = useState<CustomerMood>('calm');
  const [gender, setGender] = useState<CustomerGender>('neutral');
  const [callScope, setCallScope] = useState<CallScope>('full_call');
  const [callDirection, setCallDirection] = useState<'inbound' | 'outbound'>(defaultCallDirection);
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [ringtoneEnabled, setRingtoneEnabled] = useState(true);

  useEffect(() => {
    if (!open) return;
    setCallDirection(defaultCallDirection);
  }, [open, scenario?.id, defaultCallDirection]);

  if (!scenario) return null;

  const durationMin =
    typeof scenario.estimated_duration_minutes === 'number' &&
    scenario.estimated_duration_minutes > 0
      ? scenario.estimated_duration_minutes
      : null;

  const discKey = scenario.persona_disc_type?.toUpperCase() ?? '';
  const disc = DISC_STYLE[discKey];
  const situationBrief = scenario.situation_brief?.trim() || scenario.description?.trim() || null;
  const situationText = situationBrief ? displayText(situationBrief) : null;
  const personaName = displayText(scenario.persona_name);
  const tags = scenario.tags.slice(0, 4).map(displayTag);

  const handleStart = () => {
    void onStart({
      scenario_id: scenario.id,
      difficulty,
      customer_personality: personality,
      customer_gender: gender,
      customer_mood: mood,
      situation,
      ambient_setting: situation,
      call_scope: callScope,
      call_direction: callDirection,
      ambient_enabled: ambientEnabled,
      ambient_layers: [],
      ringtone_enabled: ringtoneEnabled,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right">
        <div className="border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-6 py-5">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Call setup
            </p>
            <DialogTitle className="text-[1.25rem] font-semibold leading-snug tracking-tight">
              {displayTitle(scenario.title)}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Configure customer situation, mood, difficulty, personality, gender, and call scope before starting your role-play call.
            </DialogDescription>
            <p className="max-w-md text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Configure how {personaName} behaves on this call — every option is enforced live with zero drift.
            </p>
          </DialogHeader>
        </div>

        <div className="space-y-5 px-6 py-5">
          {/* Hero buyer */}
          <div className="rounded-xl bg-[color:var(--s3)] p-4 ring-1 ring-[color:var(--line2)]">
            <div className="flex items-start gap-3.5">
              <div
                className={cn(
                  'flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-sn-sm font-bold text-[color:var(--blue)] ring-2',
                  disc?.ring ?? 'ring-[color:var(--blue)]/20',
                )}
              >
                {buyerInitials(scenario.persona_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sn-base font-semibold leading-tight text-[color:var(--t1)]">
                  {personaName}
                </p>
                <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
                  AI Customer · You are the sales rep
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {disc ? (
                    <span className={cn('rounded-full px-2.5 py-0.5 text-sn-xs font-semibold', disc.chip)}>
                      {disc.label}
                    </span>
                  ) : null}
                  {durationMin !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--s2)] px-2.5 py-0.5 text-sn-xs font-semibold text-[color:var(--t2)]">
                      <Clock className="size-3" aria-hidden />
                      ~{durationMin} min
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            {situationText ? (
              <p className="mt-3 border-t border-[color:var(--line2)] pt-3 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {situationText}
              </p>
            ) : null}
          </div>

          {/* 1. Customer Situation / Place */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Customer situation / place
              </h3>
              <span className="text-sn-xs text-[color:var(--t3)]">Ambient sound &amp; attention</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SITUATION_MODES.map((m) => {
                const Icon = m.icon;
                const active = situation === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSituation(m.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors',
                      active
                        ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-sn-xs font-semibold">
                      <Icon className={cn('size-3.5', active ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]')} aria-hidden />
                      {m.label}
                    </span>
                    <span className="text-[11px] leading-tight text-[color:var(--t3)]">{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Difficulty */}
          <section className="space-y-2">
            <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Difficulty
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DIFFICULTIES.map((d) => {
                const active = difficulty === d.id;
                const isHardcore = d.id === 'hardcore';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDifficulty(d.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors',
                      active
                        ? isHardcore
                          ? 'border-[color:var(--r)] bg-[color:var(--rt)] text-[color:var(--t1)]'
                          : 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span className="text-sn-xs font-semibold">{d.label}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-[color:var(--t3)]">{d.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Customer Personality */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Customer personality
              </h3>
              <span className="inline-flex items-center gap-1 text-sn-xs text-[color:var(--t3)]">
                <Sparkles className="size-3" aria-hidden />
                Rotates human voice &amp; tone
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PERSONALITIES.map((p) => {
                const active = personality === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPersonality(p.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors',
                      active
                        ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span className="text-sn-xs font-semibold">{p.label}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-[color:var(--t3)]">{p.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Customer Mood & Gender */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Customer mood
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {MOODS.map((m) => {
                  const active = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMood(m.id)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-full border px-3 py-1 text-sn-xs font-medium transition-colors',
                        active
                          ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--t1)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Customer voice gender
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {GENDERS.map((g) => {
                  const active = gender === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGender(g.id)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-full border px-3 py-1 text-sn-xs font-medium transition-colors',
                        active
                          ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--t1)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 5. Call Scope: Full Call vs Direct Scenario */}
          <section className="space-y-2">
            <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Call scope
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {CALL_SCOPES.map((s) => {
                const active = callScope === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setCallScope(s.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors',
                      active
                        ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span className="text-sn-xs font-semibold">{s.label}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-[color:var(--t3)]">{s.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 6. Call Direction & Audio Realism */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Call direction
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'outbound', label: 'Outbound', icon: PhoneOutgoing },
                    { id: 'inbound', label: 'Inbound', icon: PhoneIncoming },
                  ] as const
                ).map((dir) => {
                  const Icon = dir.icon;
                  const active = callDirection === dir.id;
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => setCallDirection(dir.id)}
                      aria-pressed={active}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sn-xs font-semibold transition-colors',
                        active
                          ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      <Icon className={cn('size-3.5', active ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]')} aria-hidden />
                      {dir.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Call audio realism
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRingtoneEnabled((v) => !v)}
                  aria-pressed={ringtoneEnabled}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sn-xs font-semibold transition-colors',
                    ringtoneEnabled
                      ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}
                >
                  Ringtone {ringtoneEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setAmbientEnabled((v) => !v)}
                  aria-pressed={ambientEnabled}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sn-xs font-semibold transition-colors',
                    ambientEnabled
                      ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}
                >
                  <Volume2 className="size-3.5" aria-hidden />
                  Ambient {ambientEnabled ? 'On' : 'Off'}
                </button>
              </div>
            </section>
          </div>

          {assignees !== null ? (
            <Panel icon={UserPlus} title="Assigned to" accent="blue">
              {assignees.length === 0 ? (
                <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  Not assigned to anyone yet. Use Assign to reps below to pick teammates.
                </p>
              ) : (
                <ul className="space-y-2">
                  {assignees.map((assignee) => (
                    <li
                      key={assignee.user_id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[color:var(--s2)]/80 px-3 py-2.5"
                    >
                      <span className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">
                        {assigneeLabel(assignee)}
                      </span>
                      {assignee.completed ? (
                        <span className="shrink-0 text-sn-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          Completed
                          {assignee.best_score != null ? ` · ${assignee.best_score}` : ''}
                        </span>
                      ) : (
                        <span className="shrink-0 text-sn-xs text-[color:var(--t3)]">Not started</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          ) : null}

          {tags.length > 0 ? (
            <div>
              <p className="mb-2 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                Topics in this scenario
              </p>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] px-2.5 py-0.5 text-sn-xs font-medium text-[color:var(--blue)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="sticky bottom-0 flex flex-col gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          {onAssign ? (
            <button
              type="button"
              onClick={onAssign}
              disabled={starting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] hover:text-[color:var(--blue)] disabled:opacity-50 sm:w-auto"
            >
              <UserPlus className="size-4" aria-hidden />
              Assign to reps
            </button>
          ) : (
            <p className="hidden text-sn-xs text-[color:var(--t3)] sm:block">
              Real call rules: ringing, 8s silence check &amp; live hang-ups
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={starting}
              className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleStart}
              disabled={starting}
              className="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(79,142,247,0.55)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {starting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Starting call
                </>
              ) : (
                <>
                  <Mic className="size-4" aria-hidden />
                  Start call
                </>
              )}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
