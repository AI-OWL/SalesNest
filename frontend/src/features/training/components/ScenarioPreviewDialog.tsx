'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Briefcase,
  Car,
  ChevronDown,
  Clock,
  Coffee,
  Dumbbell,
  Flame,
  Home,
  Loader2,
  Mic,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Plane,
  Sparkles,
  UserPlus,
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

type CallPreset = {
  id: string;
  label: string;
  difficulty: CallDifficulty;
  personality: CustomerPersonality;
  mood: CustomerMood;
  situation: CallSituation;
  callScope: CallScope;
};

const QUICK_PRESETS: ReadonlyArray<CallPreset> = [
  {
    id: 'warmup',
    label: 'Warm-up',
    difficulty: 'easy',
    personality: 'kind',
    mood: 'calm',
    situation: 'at_work',
    callScope: 'full_call',
  },
  {
    id: 'standard',
    label: 'Standard',
    difficulty: 'medium',
    personality: 'generic',
    mood: 'calm',
    situation: 'at_work',
    callScope: 'full_call',
  },
  {
    id: 'tough',
    label: 'Tough buyer',
    difficulty: 'hard',
    personality: 'skeptical',
    mood: 'guarded',
    situation: 'rushed',
    callScope: 'full_call',
  },
  {
    id: 'brutal',
    label: 'Brutal cold call',
    difficulty: 'hardcore',
    personality: 'aggressive',
    mood: 'annoyed',
    situation: 'driving',
    callScope: 'direct_scenario',
  },
];

const DIFFICULTIES: ReadonlyArray<{
  id: CallDifficulty;
  label: string;
  description: string;
}> = [
  { id: 'easy', label: 'Easy', description: 'Receptive buyer with light, straightforward questions.' },
  { id: 'medium', label: 'Medium', description: 'Everyday objections, realistic pace, and fair pushback.' },
  { id: 'hard', label: 'Hard', description: 'Skeptical buyer with layered objections and tight scrutiny.' },
  { id: 'hardcore', label: 'Hardcore', description: 'Short fuse, impatient, and hangs up fast if you waffle.' },
];

const PERSONALITIES: ReadonlyArray<{
  id: CustomerPersonality;
  label: string;
  description: string;
}> = [
  { id: 'kind', label: 'Kind', description: 'Warm and polite, gives you room to explain.' },
  { id: 'generic', label: 'Generic', description: 'Everyday pragmatic buyer — realistic and balanced.' },
  { id: 'introvert', label: 'Introvert', description: 'Quiet, brief answers; needs thoughtful discovery.' },
  { id: 'aggressive', label: 'Aggressive', description: 'Blunt, interrupts pitches, and hangs up if irritated.' },
  { id: 'analytical', label: 'Analytical', description: 'Wants concrete numbers, proof, and ROI.' },
  { id: 'skeptical', label: 'Skeptical', description: 'Challenges claims and assumes typical sales hype.' },
  { id: 'time_pressed', label: 'Time-pressed', description: 'Bottom line only — hates long intros.' },
  { id: 'price_sensitive', label: 'Price-sensitive', description: 'Anchors early on cost, budget, and discounts.' },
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
  { id: 'neutral', label: 'Any' },
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
];

const SITUATION_MODES: ReadonlyArray<{
  id: CallSituation;
  label: string;
  ambientHint: string;
  icon: typeof Briefcase;
}> = [
  { id: 'at_work', label: 'At work', ambientHint: 'Office tone & occasional keyboard clicks', icon: Briefcase },
  { id: 'driving', label: 'Driving', ambientHint: 'Car speakerphone with road hum & turn signal', icon: Car },
  { id: 'rushed', label: 'Rushed', ambientHint: 'Between meetings with calendar alerts', icon: Flame },
  { id: 'coffee_shop', label: 'Coffee shop', ambientHint: 'Cafe murmur & occasional espresso steam', icon: Coffee },
  { id: 'airport', label: 'Airport', ambientHint: 'Terminal ambience & boarding chimes', icon: Plane },
  { id: 'at_home', label: 'At home', ambientHint: 'Relaxed room tone & light household cues', icon: Home },
  { id: 'gym', label: 'Gym', ambientHint: 'Mid-workout pace & distant gym ambience', icon: Dumbbell },
  { id: 'quiet', label: 'Quiet', ambientHint: 'Clean, distraction-free room', icon: VolumeX },
];

const CALL_SCOPES: ReadonlyArray<{
  id: CallScope;
  label: string;
  description: string;
}> = [
  { id: 'full_call', label: 'Full call', description: 'Starts from pickup through discovery and close.' },
  { id: 'direct_scenario', label: 'Direct scenario', description: 'Skips pleasantries and opens on the core conflict.' },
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

function ToggleRow({
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: typeof Volume2;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[color:var(--s3)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
            checked
              ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]'
              : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sn-sm font-medium leading-tight text-[color:var(--t1)]">
            {label}
          </span>
          <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">{hint}</span>
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--line)]',
        )}
      >
        <span
          className={cn(
            'inline-block size-4 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]',
          )}
        />
      </span>
    </button>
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
  const reduceMotion = useReducedMotion();
  const [situation, setSituation] = useState<CallSituation>('at_work');
  const [difficulty, setDifficulty] = useState<CallDifficulty>('medium');
  const [personality, setPersonality] = useState<CustomerPersonality>('generic');
  const [mood, setMood] = useState<CustomerMood>('calm');
  const [gender, setGender] = useState<CustomerGender>('neutral');
  const [callScope, setCallScope] = useState<CallScope>('full_call');
  const [callDirection, setCallDirection] = useState<'inbound' | 'outbound'>(defaultCallDirection);
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [ringtoneEnabled, setRingtoneEnabled] = useState(true);
  const [briefExpanded, setBriefExpanded] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCallDirection(defaultCallDirection);
    setBriefExpanded(false);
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

  const activePreset = QUICK_PRESETS.find(
    (p) =>
      p.difficulty === difficulty &&
      p.personality === personality &&
      p.mood === mood &&
      p.situation === situation &&
      p.callScope === callScope,
  );

  const activeDifficultyMeta = DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[1];
  const activePersonalityMeta =
    PERSONALITIES.find((p) => p.id === personality) ?? PERSONALITIES[1];
  const activeSituationMeta =
    SITUATION_MODES.find((s) => s.id === situation) ?? SITUATION_MODES[0];
  const activeScopeMeta = CALL_SCOPES.find((s) => s.id === callScope) ?? CALL_SCOPES[0];
  const activeMoodMeta = MOODS.find((m) => m.id === mood) ?? MOODS[0];

  const applyPreset = (preset: CallPreset) => {
    setDifficulty(preset.difficulty);
    setPersonality(preset.personality);
    setMood(preset.mood);
    setSituation(preset.situation);
    setCallScope(preset.callScope);
  };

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
        {/* Pinned compact header */}
        <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-6 pb-4 pt-5 pr-12">
          <DialogHeader className="space-y-1 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Call setup
            </p>
            <DialogTitle className="text-[1.1875rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
              {displayTitle(scenario.title)}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Configure difficulty, call mode, customer personality, mood, voice gender, situation, and audio realism before starting your call.
            </DialogDescription>
          </DialogHeader>

          {/* Compact buyer strip */}
          <div className="mt-3.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/70 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-sn-xs font-bold text-[color:var(--blue)] ring-1',
                  disc?.ring ?? 'ring-[color:var(--blue)]/25',
                )}
              >
                {buyerInitials(scenario.persona_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                    {personaName}
                  </span>
                  {disc ? (
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', disc.chip)}>
                      {disc.label}
                    </span>
                  ) : null}
                  {durationMin !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)]">
                      <Clock className="size-3" aria-hidden />
                      ~{durationMin}m
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                  AI Customer · You are the sales rep
                </p>
              </div>
              {situationText ? (
                <button
                  type="button"
                  onClick={() => setBriefExpanded((v) => !v)}
                  aria-expanded={briefExpanded}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                >
                  Brief
                  <ChevronDown
                    className={cn(
                      'size-3.5 transition-transform duration-200',
                      briefExpanded && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
              ) : null}
            </div>
            {situationText && briefExpanded ? (
              <p className="mt-2.5 border-t border-[color:var(--line2)] pt-2.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                {situationText}
              </p>
            ) : null}
          </div>
        </div>

        {/* Scrollable setup body — min-h-0 + flex-1 + overflow-y-auto fixes right-drawer scroll */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          <div className="space-y-6 pb-4">
            {/* Quick presets */}
            <section aria-label="Quick presets" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                  Quick preset
                </span>
                <span className="text-sn-xs text-[color:var(--t3)]">
                  {activePreset ? activePreset.label : 'Custom setup'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PRESETS.map((preset) => {
                  const selected = activePreset?.id === preset.id;
                  const isBrutal = preset.id === 'brutal';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sn-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                        selected
                          ? isBrutal
                            ? 'border-[color:var(--r)] bg-[color:var(--rt)] text-[color:var(--t1)]'
                            : 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)]/70 text-[color:var(--t2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'size-1.5 rounded-full',
                          isBrutal
                            ? 'bg-[color:var(--r)]'
                            : preset.id === 'tough'
                              ? 'bg-[color:var(--a)]'
                              : preset.id === 'warmup'
                                ? 'bg-[color:var(--g)]'
                                : 'bg-[color:var(--blue)]',
                        )}
                      />
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Group 1: The Call */}
            <div className="space-y-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
              {/* Difficulty segmented control */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">Difficulty</h3>
                  <span
                    className={cn(
                      'text-sn-xs font-medium',
                      difficulty === 'hardcore' ? 'text-[color:var(--r)]' : 'text-[color:var(--t3)]',
                    )}
                  >
                    {activeDifficultyMeta.label}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Difficulty"
                  className="grid grid-cols-4 gap-1 rounded-xl bg-[color:var(--s3)] p-1"
                >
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
                          'relative rounded-lg px-2 py-2 text-sn-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                          active
                            ? isHardcore
                              ? 'bg-[color:var(--rt)] text-[color:var(--r)] shadow-sm ring-1 ring-[color:var(--r)]/40'
                              : 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                            : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
                <motion.p
                  key={difficulty}
                  initial={reduceMotion ? false : { opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="text-sn-xs text-[color:var(--t3)]"
                >
                  {activeDifficultyMeta.description}
                </motion.p>
              </section>

              <div className="border-t border-[color:var(--line2)]" />

              {/* Call scope + Direction side by side */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <section className="space-y-2">
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">Call scope</h3>
                  <div
                    role="group"
                    aria-label="Call scope"
                    className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--s3)] p-1"
                  >
                    {CALL_SCOPES.map((s) => {
                      const active = callScope === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCallScope(s.id)}
                          aria-pressed={active}
                          className={cn(
                            'rounded-lg px-2 py-2 text-sn-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                            active
                              ? 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                              : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          {s.id === 'full_call' ? 'Full call' : 'Direct'}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-snug text-[color:var(--t3)]">
                    {activeScopeMeta.description}
                  </p>
                </section>

                <section className="space-y-2">
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">Direction</h3>
                  <div
                    role="group"
                    aria-label="Call direction"
                    className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--s3)] p-1"
                  >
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
                            'inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sn-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                            active
                              ? 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                              : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          <Icon
                            className={cn(
                              'size-3.5',
                              active ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
                            )}
                            aria-hidden
                          />
                          {dir.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-snug text-[color:var(--t3)]">
                    {callDirection === 'outbound'
                      ? 'You call them; they answer cold.'
                      : 'They called you looking for help.'}
                  </p>
                </section>
              </div>
            </div>

            {/* Group 2: The Customer */}
            <div className="space-y-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
              {/* Personality */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">
                    Customer personality
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[color:var(--t3)]">
                    <Sparkles className="size-3" aria-hidden />
                    Shapes voice &amp; tone
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PERSONALITIES.map((p) => {
                    const active = personality === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPersonality(p.id)}
                        aria-pressed={active}
                        className={cn(
                          'rounded-xl border px-3 py-1.5 text-sn-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                          active
                            ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] font-semibold text-[color:var(--t1)]'
                            : 'border-[color:var(--line2)] bg-[color:var(--s3)]/70 text-[color:var(--t2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-sn-xs text-[color:var(--t3)]">
                  {activePersonalityMeta.description}
                </p>
              </section>

              <div className="border-t border-[color:var(--line2)]" />

              {/* Mood */}
              <section className="space-y-2">
                <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">Opening mood</h3>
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
                          'rounded-full border px-3 py-1.5 text-sn-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                          active
                            ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] font-semibold text-[color:var(--t1)]'
                            : 'border-[color:var(--line2)] bg-[color:var(--s3)]/70 text-[color:var(--t2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="border-t border-[color:var(--line2)]" />

              {/* Voice gender */}
              <section className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">
                    Customer voice
                  </h3>
                  <p className="text-[11px] text-[color:var(--t3)]">
                    Fresh human voice picked each call
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Customer voice gender"
                  className="grid grid-cols-3 gap-1 rounded-xl bg-[color:var(--s3)] p-1 sm:w-52"
                >
                  {GENDERS.map((g) => {
                    const active = gender === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGender(g.id)}
                        aria-pressed={active}
                        className={cn(
                          'rounded-lg px-2.5 py-1.5 text-sn-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                          active
                            ? 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                            : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Group 3: Environment & Audio */}
            <div className="space-y-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">
                    Where they are
                  </h3>
                  <span className="truncate text-[11px] text-[color:var(--t3)]">
                    {activeSituationMeta.ambientHint}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                          'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sn-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                          active
                            ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] font-semibold text-[color:var(--t1)]'
                            : 'border-[color:var(--line2)] bg-[color:var(--s3)]/70 text-[color:var(--t2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        <Icon
                          className={cn(
                            'size-3.5 shrink-0',
                            active ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
                          )}
                          aria-hidden
                        />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="border-t border-[color:var(--line2)]" />

              <section className="space-y-1">
                <ToggleRow
                  icon={Phone}
                  label="Phone ringing"
                  hint="Plays realistic ringback until the buyer picks up"
                  checked={ringtoneEnabled}
                  onChange={setRingtoneEnabled}
                />
                <ToggleRow
                  icon={Volume2}
                  label="Background ambience"
                  hint="Subtle environment audio you can adjust mid-call"
                  checked={ambientEnabled}
                  onChange={setAmbientEnabled}
                />
              </section>
            </div>

            {assignees !== null ? (
              <section className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
                    <UserPlus className="size-3.5" aria-hidden />
                  </span>
                  <h3 className="text-sn-xs font-semibold text-[color:var(--t1)]">Assigned to</h3>
                </div>
                {assignees.length === 0 ? (
                  <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">
                    Not assigned to anyone yet. Use Assign to reps below to pick teammates.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {assignees.map((assignee) => (
                      <li
                        key={assignee.user_id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[color:var(--s3)]/70 px-3 py-2"
                      >
                        <span className="min-w-0 truncate text-sn-xs font-medium text-[color:var(--t1)]">
                          {assigneeLabel(assignee)}
                        </span>
                        {assignee.completed ? (
                          <span className="shrink-0 text-sn-xs font-semibold text-[color:var(--g)]">
                            Completed
                            {assignee.best_score != null ? ` · ${assignee.best_score}` : ''}
                          </span>
                        ) : (
                          <span className="shrink-0 text-sn-xs text-[color:var(--t3)]">
                            Not started
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}

            {tags.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                  Topics in this scenario
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[color:var(--s3)] px-2.5 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Pinned footer with live recipe summary + primary CTA */}
        <div className="shrink-0 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3.5">
          <p className="mb-2.5 truncate text-[11px] font-medium text-[color:var(--t3)]">
            {activeDifficultyMeta.label} · {activePersonalityMeta.label} · {activeMoodMeta.label} ·{' '}
            {activeSituationMeta.label} · {activeScopeMeta.label}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
              <span className="hidden text-sn-xs text-[color:var(--t3)] sm:inline">
                8s silence check · live hang-ups
              </span>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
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
                className="inline-flex h-10 min-w-[152px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(79,142,247,0.55)] transition-opacity hover:opacity-90 disabled:opacity-50"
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
