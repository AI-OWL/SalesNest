'use client';

import { useState, type FormEvent } from 'react';
import { cn } from '@/lib/utils';
import type { HowWouldYouSayConfig } from '../howWouldYouSay';

const fontApp = 'var(--font-app)';

const MIN_LEN = 3;

export interface HowWouldYouSayCheckpointProps {
  config: HowWouldYouSayConfig;
  value: string;
  onChange: (value: string) => void;
  variant?: 'learner' | 'admin';
}

export function HowWouldYouSayCheckpoint({
  config,
  value,
  onChange,
  variant = 'learner',
}: HowWouldYouSayCheckpointProps) {
  const [touched, setTouched] = useState(false);
  const ready = value.trim().length >= MIN_LEN;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
  }

  const scenario = config.scenario?.trim();
  const scenarioLabel = config.scenarioLabel?.trim() || 'Situation';

  return (
    <div style={{ fontFamily: fontApp }}>
      <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
        Checkpoint
      </p>
      <h3 className="mt-2 text-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-xl">
        {config.prompt}
      </h3>
      {scenario ? (
        <div
          className={cn(
            'mt-5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3',
          )}
        >
          <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            {scenarioLabel}
          </p>
          <p className="mt-2 text-[1.05rem] leading-[1.65] text-[color:var(--t1)]">{scenario}</p>
        </div>
      ) : variant === 'admin' ? (
        <p className="mt-4 text-sm leading-relaxed text-[color:var(--t3)]">
          Add a situation in the editor to show what the learner responds to.
        </p>
      ) : null}
      <form onSubmit={submit} className="mt-6 space-y-3">
        <label className="block text-sn-sm font-medium text-[color:var(--t2)]">
          Your line
        </label>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setTouched(true)}
          rows={4}
          maxLength={480}
          placeholder="Type how you’d say it…"
          className={cn(
            'w-full resize-y rounded-xl border bg-[color:var(--s1)] px-4 py-3 text-[1.05rem] leading-[1.6] text-[color:var(--t1)]',
            'border-[color:var(--line2)] placeholder:text-[color:var(--t3)]',
            'focus:border-[color:var(--blue)] focus:outline-none focus:ring-2 focus:ring-[color:var(--bt)]',
          )}
        />
        {touched && !ready ? (
          <p className="text-sn-sm text-[color:var(--t2)]">
            Add a short line — then continue to see Say this / Not this.
          </p>
        ) : null}
      </form>
    </div>
  );
}

export const HOW_WOULD_YOU_SAY_MIN_LEN = MIN_LEN;
