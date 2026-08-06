'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface TuneTheLineProps extends InteractionBaseProps {
  blockType: string;
  raw: Record<string, unknown>;
}

type SpectrumConfig = {
  leftLabel: string;
  rightLabel: string;
  /** Inclusive zone [0–100] that counts as correct (strong-delivery band). */
  zone: [number, number];
  lines: { at: number; text: string }[];
  strongItems: string[];
  avoidItems: string[];
};

/** Canonical poles from read_pitch_delivery heuristic / locked pilot content. */
const CANONICAL_STRONG = [
  'calm',
  'confident',
  'conversational',
  'paced appropriately',
  'easy to follow',
] as const;

const CANONICAL_AVOID = [
  'sounding rushed',
  'monotone delivery',
  'robotic communication',
  'sounding overly scripted',
] as const;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringItems(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean)
    : [];
}

function quotedLinesFromSections(raw: Record<string, unknown>): string[] {
  const sections = Array.isArray(raw.sections) ? raw.sections : [];
  const out: string[] = [];
  for (const sec of sections) {
    const body = typeof asRecord(sec).body === 'string' ? String(asRecord(sec).body) : '';
    const matches = body.matchAll(/['‘]([^'’]{12,160})['’]/g);
    for (const m of matches) {
      const line = m[1]?.trim();
      if (line) out.push(line);
    }
  }
  return out;
}

/**
 * Poles from Strong delivery / Avoid sections when present; otherwise the locked
 * canonical pitch-delivery poles. Example lines prefer real quoted speech from
 * the block's sections, then grounded continuum lines between those poles.
 */
function spectrumFromPitchDelivery(raw: Record<string, unknown>): SpectrumConfig {
  const sections = Array.isArray(raw.sections) ? raw.sections : [];
  let strongItems: string[] = [];
  let avoidItems: string[] = [];

  for (const sec of sections) {
    const row = asRecord(sec);
    const heading = typeof row.heading === 'string' ? row.heading.toLowerCase() : '';
    const items = stringItems(row.items);
    if (!items.length) continue;
    if (heading.includes('strong') || heading.includes('delivery is')) {
      strongItems = items;
    } else if (heading.includes('avoid')) {
      avoidItems = items;
    }
  }

  if (!strongItems.length) strongItems = [...CANONICAL_STRONG];
  if (!avoidItems.length) avoidItems = [...CANONICAL_AVOID];

  const leftLabel = avoidItems.slice(0, 2).join(' · ');
  const rightLabel = strongItems.slice(0, 2).join(' · ');

  const quoted = quotedLinesFromSections(raw);
  // Prefer authored quotes mapped onto the continuum when we have enough of them.
  let lines: SpectrumConfig['lines'];
  if (quoted.length >= 2) {
    const flat = quoted[0]!;
    const mid = quoted[Math.floor((quoted.length - 1) / 2)]!;
    const strong = quoted[quoted.length - 1]!;
    lines = [
      { at: 10, text: flat },
      { at: 48, text: mid },
      { at: 82, text: strong },
    ];
  } else {
    // Grounded in the locked poles (rushed/scripted → calm/conversational).
    lines = [
      {
        at: 8,
        text:
          'So our platform has fifteen features and integrations and reporting and — anyway, let me just keep going through the list…',
      },
      {
        at: 45,
        text:
          "We help teams cut ramp time. I'll go a little quick so we can cover everything — happy to slow down if you need.",
      },
      {
        at: 78,
        text:
          'We help teams like yours cut ramp time with practice on real calls. I can keep this conversational — what would be most useful to hear first?',
      },
    ];
  }

  return {
    leftLabel,
    rightLabel,
    zone: [65, 95],
    lines,
    strongItems,
    avoidItems,
  };
}

function pickLine(lines: SpectrumConfig['lines'], value: number): string {
  let best = lines[0]?.text ?? '';
  let bestDist = Infinity;
  for (const row of lines) {
    const d = Math.abs(row.at - value);
    if (d < bestDist) {
      bestDist = d;
      best = row.text;
    }
  }
  return best;
}

function resolveSpectrum(blockType: string, raw: Record<string, unknown>): SpectrumConfig {
  if (blockType === 'read_pitch_delivery') {
    return spectrumFromPitchDelivery(raw);
  }
  return spectrumFromPitchDelivery(raw);
}

/**
 * Spectrum / judgment slider. Routed only via SPECTRUM_BLOCK_TYPES allowlist.
 */
export function TuneTheLine({
  blockType,
  raw,
  onComplete,
  onArtifact,
  variant = 'learner',
}: TuneTheLineProps) {
  const spectrum = useMemo(() => resolveSpectrum(blockType, raw), [blockType, raw]);
  const [value, setValue] = useState(50);
  const [submitted, setSubmitted] = useState(false);
  const doneRef = useRef(false);

  const line = useMemo(() => pickLine(spectrum.lines, value), [spectrum.lines, value]);
  const inZone = value >= spectrum.zone[0] && value <= spectrum.zone[1];

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  function submit() {
    setSubmitted(true);
    if (!inZone || doneRef.current) return;
    doneRef.current = true;
    onArtifact?.({
      sourceFormat: 'tune_the_line',
      content: line,
      label: `Strong delivery (${spectrum.strongItems.slice(0, 3).join(', ')})`,
    });
    onComplete();
  }

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <p className="text-sm text-[color:var(--t2)]">
        Drag the slider — the delivery line updates live. Land in the strong-delivery zone.
      </p>

      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 space-y-4">
        <p className="text-base leading-relaxed text-[color:var(--t1)]">&ldquo;{line}&rdquo;</p>

        <div>
          <input
            type="range"
            min={0}
            max={100}
            value={value}
            onChange={(e) => {
              setSubmitted(false);
              setValue(Number(e.target.value));
            }}
            className="w-full"
            aria-label="Delivery spectrum"
          />
          <div className="mt-1 flex justify-between gap-3 text-xs text-[color:var(--t2)]">
            <span className="max-w-[45%] text-left">Avoid: {spectrum.leftLabel}</span>
            <span className="max-w-[45%] text-right">Strong: {spectrum.rightLabel}</span>
          </div>
        </div>

        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
          Strong: {spectrum.strongItems.join(' · ')}. Avoid: {spectrum.avoidItems.join(' · ')}.
        </p>

        <button
          type="button"
          className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-sm font-medium text-white"
          onClick={submit}
        >
          Lock this zone
        </button>

        {submitted ? (
          <p
            className={cn(
              'text-sm',
              inZone ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
            )}
          >
            {inZone
              ? 'In the strong-delivery zone.'
              : `Outside the zone (${spectrum.zone[0]}–${spectrum.zone[1]}). Adjust and lock again.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
