'use client';

// ── Persona emotion colour / label maps ──────────────────────────────────────

const PERSONA_STATE_META: Record<
  string,
  { label: string; color: string; pulse?: boolean }
> = {
  warm:          { label: 'Warm',          color: '#22C55E' },
  professional:  { label: 'Professional',  color: '#60A5FA' },
  guarded:       { label: 'Guarded',       color: '#94A3B8' },
  cold:          { label: 'Cold',          color: '#64748B' },
  irritated:     { label: 'Irritated',     color: '#F97316', pulse: true },
  shutting_down: { label: 'Shutting Down', color: '#EF4444', pulse: true },
  curious:       { label: 'Curious',       color: '#818CF8' },
  engaged:       { label: 'Engaged',       color: '#34D399' },
  delighted:     { label: 'Delighted',     color: '#10B981' },
  suspicious:    { label: 'Suspicious',    color: '#F59E0B' },
  sarcastic:     { label: 'Sarcastic',     color: '#FB923C' },
};

// ── User emotion colour / label maps ─────────────────────────────────────────

const USER_EMOTION_META: Record<
  string,
  { label: string; color: string; icon: string }
> = {
  neutral:       { label: 'Neutral',        color: '#94A3B8', icon: '💬' },
  anger:         { label: 'Angry',          color: '#EF4444', icon: '😤' },
  rudeness:      { label: 'Rude',           color: '#F97316', icon: '😠' },
  impatience:    { label: 'Impatient',      color: '#F59E0B', icon: '⏱' },
  doubt:         { label: 'Doubtful',       color: '#94A3B8', icon: '🤨' },
  scepticism:    { label: 'Sceptical',      color: '#6366F1', icon: '🧐' },
  nervousness:   { label: 'Nervous',        color: '#A78BFA', icon: '😟' },
  pressure:      { label: 'Pressuring',     color: '#FB7185', icon: '🔻' },
  condescension: { label: 'Condescending',  color: '#F97316', icon: '😏' },
  resignation:   { label: 'Disengaging',    color: '#64748B', icon: '😑' },
  confusion:     { label: 'Confused',       color: '#7DD3FC', icon: '😕' },
  enthusiasm:    { label: 'Enthusiastic',   color: '#34D399', icon: '😊' },
  excitement:    { label: 'Excited',        color: '#10B981', icon: '🤩' },
};

// ── Coaching hints triggered by combination ───────────────────────────────────

const COACHING_HINTS: Record<string, string> = {
  'anger-irritated':           'Acknowledge their frustration — name it before responding.',
  'anger-cold':                'Stay calm. Apologise for the impact, not the price.',
  'rudeness-shutting_down':    'They are leaving. Try: "I hear you — what would make this worth staying on?"',
  'impatience-irritated':      'Cut to the bottom line immediately. Lead with the number.',
  'doubt-suspicious':          'Share a specific comparable example. Data beats confidence here.',
  'scepticism-sarcastic':      'Agree with their scepticism first. "You\'re right to push back on that."',
  'pressure-cold':             'Drop the urgency tactic. It backfired. Refocus on their problem.',
  'enthusiasm-engaged':        'They are leaning in — ask a discovery question now, don\'t pitch.',
  'excitement-delighted':      'Buying signal detected. Move to next steps before losing momentum.',
  'nervousness-guarded':       'Slow down. Ask: "What\'s the main thing you want to make sure we cover?"',
  'confusion-professional':    'Stop and clarify. Ask: "What part wasn\'t clear — I want to make sure I explain it properly."',
  'resignation-shutting_down': 'Critical: name the exit. "It sounds like something\'s giving you pause — what is it?"',
};

function getCoachingHint(
  userEmotion: string | undefined,
  personaState: string | undefined
): string | null {
  if (!userEmotion || !personaState) return null;
  const key = `${userEmotion}-${personaState}`;
  return COACHING_HINTS[key] || null;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ValenceBar({ value }: { value: number }) {
  const pct = Math.round(((value + 1) / 2) * 100);
  const color = value > 0.2 ? '#22C55E' : value < -0.2 ? '#EF4444' : '#94A3B8';
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
        style={{ width: `${pct}%`, background: color }}
      />
      <div
        className="absolute top-0 left-1/2 h-full w-[1px] -translate-x-1/2 bg-border"
        aria-hidden
      />
    </div>
  );
}

interface UserEmotionCardProps {
  emotion: {
    primary: string;
    secondary: string | null;
    valence: number;
    intensity: number;
    is_negative: boolean;
    is_recovering: boolean;
  };
}

function UserEmotionCard({ emotion }: UserEmotionCardProps) {
  const meta = USER_EMOTION_META[emotion.primary] || {
    label: emotion.primary,
    color: '#94A3B8',
    icon: '💬',
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-3">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          You
        </span>
        {emotion.is_recovering && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-600">
            Recovering
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xl" aria-hidden>
          {meta.icon}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground" style={{ color: meta.color }}>
            {meta.label}
          </p>
          {emotion.secondary && USER_EMOTION_META[emotion.secondary] && (
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              + {USER_EMOTION_META[emotion.secondary].label}
            </p>
          )}
        </div>
      </div>
      <ValenceBar value={emotion.valence} />
      <div className="flex justify-between text-[9px] text-muted-foreground">
        <span>Negative</span>
        <span>Neutral</span>
        <span>Positive</span>
      </div>
    </div>
  );
}

interface PersonaEmotionCardProps {
  emotion: {
    persona_state: string;
    user_emotion: string;
    persona_valence: number;
    description: string;
  };
  personaName: string;
}

function PersonaEmotionCard({ emotion, personaName }: PersonaEmotionCardProps) {
  const meta = PERSONA_STATE_META[emotion.persona_state] || {
    label: emotion.persona_state,
    color: '#94A3B8',
  };
  return (
    <div
      className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 transition-colors duration-500"
      style={{ borderColor: `${meta.color}40` }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {personaName}
        </span>
        {meta.pulse && (
          <span
            className="inline-block h-2 w-2 animate-pulse rounded-full"
            style={{ background: meta.color }}
            aria-hidden
          />
        )}
      </div>
      <p
        className="text-sm font-semibold transition-colors duration-500"
        style={{ color: meta.color }}
      >
        {meta.label}
      </p>
      <ValenceBar value={emotion.persona_valence} />
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export interface LiveEmotionPanelProps {
  userEmotion: {
    primary: string;
    secondary: string | null;
    valence: number;
    intensity: number;
    is_negative: boolean;
    is_recovering: boolean;
  } | null;
  personaEmotion: {
    persona_state: string;
    user_emotion: string;
    user_valence: number;
    persona_valence: number;
    description: string;
  } | null;
  personaName: string;
}

export function LiveEmotionPanel({
  userEmotion,
  personaEmotion,
  personaName,
}: LiveEmotionPanelProps) {
  const hint = getCoachingHint(
    userEmotion?.primary,
    personaEmotion?.persona_state
  );

  if (!userEmotion && !personaEmotion) {
    return (
      <div className="flex flex-col gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
        <span className="text-[11px] text-muted-foreground">
          Emotional radar — listening…
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3">
      <div className="mb-0.5 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Emotional Radar
        </span>
        <span className="text-[9px] italic text-muted-foreground">Live</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {userEmotion && <UserEmotionCard emotion={userEmotion} />}
        {personaEmotion && (
          <PersonaEmotionCard emotion={personaEmotion} personaName={personaName} />
        )}
      </div>

      {hint && (
        <div className="mt-1 rounded-lg border border-amber-500/20 bg-amber-500/8 px-3 py-2 animate-in fade-in duration-300">
          <p className="text-[11px] leading-snug text-amber-800 dark:text-amber-300">
            <span className="font-semibold">Coaching: </span>
            {hint}
          </p>
        </div>
      )}
    </div>
  );
}
