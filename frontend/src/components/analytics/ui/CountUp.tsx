'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { MOTION, useIntroOnce } from '@/components/analytics/ui/motion';

type Part =
  | { kind: 'text'; text: string }
  | { kind: 'num'; target: number; decimals: number; grouped: boolean; suffix: string };

const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/g;

function splitValue(raw: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = NUM_RE.exec(raw))) {
    if (match.index > last) {
      parts.push({ kind: 'text', text: raw.slice(last, match.index) });
    }
    const token = match[0];
    const after = raw.slice(match.index + token.length);
    const suffixMatch = after.match(/^(\s*)([KMBkmb%])/);
    const suffix = suffixMatch?.[2] ?? '';
    const decimals = token.includes('.') ? (token.split('.')[1]?.length ?? 0) : 0;
    parts.push({
      kind: 'num',
      target: Number(token.replace(/,/g, '')),
      decimals,
      grouped: token.includes(','),
      suffix,
    });
    last = match.index + token.length + (suffixMatch ? suffixMatch[0].length : 0);
  }
  if (last < raw.length) parts.push({ kind: 'text', text: raw.slice(last) });
  if (parts.length === 0) parts.push({ kind: 'text', text: raw });
  return parts;
}

function formatNum(value: number, decimals: number, grouped: boolean) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouped,
  });
}

function renderParts(parts: Part[], progress: number) {
  return parts
    .map((part) => {
      if (part.kind === 'text') return part.text;
      const n = formatNum(part.target * progress, part.decimals, part.grouped);
      return `${n}${part.suffix}`;
    })
    .join('');
}

export function CountUp({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const intro = useIntroOnce();
  const reduce = useReducedMotion() === true;
  const parts = splitValue(value);
  const numeric = parts.some((part) => part.kind === 'num');
  const played = useRef(false);
  const [display, setDisplay] = useState(() =>
    intro && !reduce && numeric ? renderParts(parts, 0) : value,
  );

  useEffect(() => {
    if (!intro || reduce || !numeric || played.current) {
      setDisplay(value);
      return;
    }
    played.current = true;
    const next = splitValue(value);
    const controls = animate(0, 1, {
      duration: MOTION.count,
      ease: MOTION.ease,
      onUpdate: (progress) => setDisplay(renderParts(next, progress)),
    });
    return () => controls.stop();
  }, [intro, numeric, reduce, value]);

  return (
    <span className={cn('relative inline-grid tabular-nums', className)}>
      <span className="invisible col-start-1 row-start-1" aria-hidden>
        {value}
      </span>
      <span className="col-start-1 row-start-1">{display}</span>
    </span>
  );
}
