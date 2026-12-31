'use client';

import type { SessionScores } from '@/types';

type Line = { speaker: string; text: string; timestamp?: string };

const FILLERS = /\b(um|uh|erm|ah|like|you know|sort of|kind of)\b/gi;

function words(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function secondsOf(stamp?: string) {
  if (!stamp) return null;
  const parts = stamp.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) {
    const d = new Date(stamp);
    return Number.isNaN(d.getTime()) ? null : d.getTime() / 1000;
  }
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return null;
}

export function callMetrics(transcript: Line[], durationSeconds?: number | null) {
  const user = transcript.filter((m) => m.speaker === 'user');
  const ai = transcript.filter((m) => m.speaker !== 'user');
  const userWords = user.reduce((n, m) => n + words(m.text), 0);
  const aiWords = ai.reduce((n, m) => n + words(m.text), 0);
  const total = userWords + aiWords;
  const talkPct = total ? Math.round((userWords / total) * 100) : null;
  const fillerCount = user.reduce((n, m) => n + (m.text.match(FILLERS)?.length ?? 0), 0);
  const minutes = durationSeconds && durationSeconds > 0 ? durationSeconds / 60 : null;
  const fillerPerMin = minutes ? Math.round((fillerCount / minutes) * 10) / 10 : null;
  const wpm = minutes && userWords ? Math.round(userWords / minutes) : null;

  let longest = 0;
  let run = 0;
  let runStart: number | null = null;
  let prev: number | null = null;
  for (const line of transcript) {
    const at = secondsOf(line.timestamp);
    if (line.speaker === 'user') {
      if (runStart == null) runStart = at;
      run += words(line.text);
      prev = at;
    } else {
      if (runStart != null && prev != null && at != null) longest = Math.max(longest, at - runStart);
      else longest = Math.max(longest, Math.round((run / 150) * 60));
      run = 0;
      runStart = null;
    }
  }
  if (run) longest = Math.max(longest, Math.round((run / 150) * 60));

  return { talkPct, fillerPerMin, wpm, longestSec: transcript.length ? longest : null, fillerCount };
}

function fmtClock(sec: number) {
  const whole = Math.max(0, Math.round(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
      <p className="text-sn-xs text-[color:var(--t3)]">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[color:var(--t1)]">{value}</p>
      <p className="mt-1 text-sn-xs text-[color:var(--t2)]">{hint}</p>
    </div>
  );
}

export function CallScoreboard({
  transcript,
  durationSeconds,
  scores,
  strengths,
  improvements,
}: {
  transcript: Line[];
  durationSeconds?: number | null;
  scores?: SessionScores | null;
  strengths?: string[];
  improvements?: string[];
}) {
  const m = callMetrics(transcript, durationSeconds);
  const talkGood = m.talkPct == null ? null : m.talkPct >= 40 && m.talkPct <= 60;
  const fillerGood = m.fillerPerMin == null ? null : m.fillerPerMin <= 2;
  const paceGood = m.wpm == null ? null : m.wpm >= 130 && m.wpm <= 160;
  const monoGood = m.longestSec == null ? null : m.longestSec <= 60;
  const rows: { label: string; value: number | null }[] = [
    { label: 'Overall', value: scores ? Math.round(scores.overall) : null },
    { label: 'Tonality', value: scores ? Math.round(scores.tonality) : null },
    { label: 'Pacing', value: scores ? Math.round(scores.pacing) : null },
    { label: 'Objections', value: scores?.objection_handling == null ? null : Math.round(scores.objection_handling) },
    { label: 'Talk / listen', value: scores ? Math.round(scores.talk_listen_ratio) : null },
  ];

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">Scorecard</p>
          <h2 className="mt-1 text-lg font-semibold text-[color:var(--t1)]">Call metrics</h2>
        </div>
        {scores ? (
          <p className="text-2xl font-semibold tabular-nums text-[color:var(--t1)]">{Math.round(scores.overall)}</p>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Talk / listen ratio" value={m.talkPct == null ? '—' : `${m.talkPct}%`} hint={talkGood == null ? 'Needs a transcript' : talkGood ? 'In recommended range' : 'Outside 40–60% talk'} />
        <Metric label="Filler words" value={m.fillerPerMin == null ? '—' : `${m.fillerPerMin} / min`} hint={fillerGood == null ? 'Needs call duration' : fillerGood ? 'In recommended range' : 'Above recommended range'} />
        <Metric label="Talk speed" value={m.wpm == null ? '—' : `${m.wpm} words / min`} hint={paceGood == null ? 'Needs call duration' : paceGood ? 'In recommended range' : 'Outside 130–160 wpm'} />
        <Metric label="Longest monologue" value={m.longestSec == null ? '—' : fmtClock(m.longestSec)} hint={monoGood == null ? 'Needs a transcript' : monoGood ? 'In recommended range' : 'Longer than 60 seconds'} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">AI review</p>
          <ul className="mt-3 space-y-2">
            {rows.map((r) => (
              <li key={r.label} className="flex items-center justify-between text-sn-sm">
                <span className="text-[color:var(--t2)]">{r.label}</span>
                <span className="tabular-nums text-[color:var(--t1)]">{r.value == null ? '—' : r.value}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">AI coaching</p>
          {!strengths?.length && !improvements?.length ? (
            <p className="mt-3 text-sn-sm text-[color:var(--t3)]">Coaching appears after the call is scored.</p>
          ) : (
            <div className="mt-3 space-y-3 text-sn-sm">
              {strengths?.length ? (
                <div>
                  <p className="font-medium text-[color:var(--gt)]">What worked</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[color:var(--t2)]">{strengths.slice(0, 4).map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              ) : null}
              {improvements?.length ? (
                <div>
                  <p className="font-medium text-[color:var(--at)]">What to change</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[color:var(--t2)]">{improvements.slice(0, 4).map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
