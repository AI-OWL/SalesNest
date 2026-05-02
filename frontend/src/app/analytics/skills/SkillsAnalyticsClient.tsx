'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  BarChart2, RefreshCw, TrendingUp, TrendingDown, Minus,
  FileText, Award, ChevronRight,
} from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { AppShell } from '@/components/layout/AppShell';
import { SkillRadar, SkillHistoryChart } from '@/components/analytics/SkillRadar';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';

// ── Constants ──────────────────────────────────────────────────────────────

const SKILL_KEYS = [
  'empathy', 'confidence', 'objection_handling', 'clarity',
  'pacing', 'active_listening', 'closing', 'rapport',
];
const SKILL_LABELS: Record<string, string> = {
  empathy: 'Empathy',          confidence: 'Confidence',
  objection_handling: 'Objections', clarity: 'Clarity',
  pacing: 'Pacing',            active_listening: 'Listening',
  closing: 'Closing',          rapport: 'Rapport',
};

// Colour per score bracket
function scoreColor(v: number) {
  if (v >= 75) return 'var(--sn-green)';
  if (v >= 50) return 'var(--sn-gold)';
  return 'var(--sn-chart-negative)';
}

// ── Skill grid card ────────────────────────────────────────────────────────

function SkillCard({
  label, score, prev, delay,
}: { label: string; score: number; prev: number | null; delay: number }) {
  const delta = prev != null ? score - prev : null;
  const color = scoreColor(score);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="rounded-2xl p-4 border flex flex-col gap-3"
      style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        {delta != null && delta !== 0 && (
          <span className="flex items-center gap-0.5 text-[10px] font-bold"
            style={{ color: delta > 0 ? 'var(--sn-green)' : 'var(--sn-chart-negative)' }}>
            {delta > 0
              ? <TrendingUp className="w-3 h-3" />
              : <TrendingDown className="w-3 h-3" />}
            {Math.abs(delta).toFixed(1)}
          </span>
        )}
        {delta === 0 && (
          <span className="flex items-center gap-0.5 text-[10px]" style={{ color: 'var(--sn-text-3)' }}>
            <Minus className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Progress bar */}
      <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ delay: delay + 0.15, duration: 0.5 }}
        />
      </div>

      <span className="text-xl font-black tabular-nums" style={{ color }}>
        {score > 0 ? score.toFixed(0) : '—'}
      </span>
    </motion.div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function SkillsHubPage() {
  const router = useRouter();
  const [activeSkills, setActiveSkills] = useState(SKILL_KEYS.slice(0, 4));

  const { data, isLoading, error, refetch, isRefetching } = useQuery<SkillRadarData>({
    queryKey: ['skill-radar'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) throw new Error(r.error ?? 'Failed');
      return r.data;
    },
    staleTime: 60_000,
  });

  const toggleSkill = (key: string) => {
    setActiveSkills(prev =>
      prev.includes(key)
        ? prev.length > 1 ? prev.filter(k => k !== key) : prev
        : [...prev, key],
    );
  };

  const callsAnalyzed = data?.current?.calls_analyzed ?? 0;

  return (
    <AppShell>
      <div className="page-enter p-6 lg:p-8 max-w-6xl mx-auto space-y-10">

        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Skills</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Your 8-axis performance profile and skill growth over time.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              <Link href="/analytics" className="font-medium text-primary underline-offset-4 hover:underline">
                ← Learning analytics overview
              </Link>
            </p>
          </div>
          <button
            onClick={() => refetch()}
            disabled={isRefetching}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-muted-foreground border hover:text-foreground transition-all"
            style={{ borderColor: 'var(--sn-border-md)', background: 'var(--sn-bg-elevated)' }}
          >
            <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div
            className="rounded-xl border p-4 text-sm text-red-400"
            style={{
              background: 'var(--sn-chart-negative-soft)',
              borderColor: 'var(--sn-chart-negative-border)',
            }}
          >
            Failed to load skill data.{' '}
            <button onClick={() => refetch()} className="underline">Retry</button>
          </div>
        )}

        {/* ── Zero-state ── */}
        {!isLoading && callsAnalyzed === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl p-10 border text-center space-y-5"
            style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
          >
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto"
              style={{ background: 'var(--sn-red-soft)' }}>
              <BarChart2 className="w-7 h-7" style={{ color: 'var(--sn-red)' }} />
            </div>
            <div>
              <h3 className="font-bold text-foreground text-lg">Your Skill Profile is waiting</h3>
              <p className="text-sm text-muted-foreground mt-2 max-w-xs mx-auto leading-relaxed">
                Complete 3 practice calls to unlock your personalised 8-axis skill breakdown and track
                progress over time.
              </p>
            </div>
            <button
              onClick={() => router.push('/training')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 hover:-translate-y-0.5"
              style={{ background: 'var(--sn-red)' }}
            >
              Start a Practice Session →
            </button>
          </motion.div>
        )}

        {/* ── Radar + skill grid ── */}
        {(isLoading || callsAnalyzed > 0) && (
          <>
            {/* Sub-header with call count */}
            {!isLoading && callsAnalyzed > 0 && (
              <p className="text-xs text-muted-foreground -mb-6">
                Based on{' '}
                <span className="font-semibold text-foreground">{callsAnalyzed} call{callsAnalyzed !== 1 ? 's' : ''}</span>
              </p>
            )}

            {/* Radar + all-skills list side by side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              <div className="rounded-2xl p-6 border" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <h2 className="font-semibold text-foreground mb-4 text-sm">Skill Radar</h2>
                <SkillRadar data={data} loading={isLoading} compact={false} />
              </div>

              {/* Skill breakdown table */}
              <div className="rounded-2xl border overflow-hidden" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <div className="px-4 py-3 border-b text-sm font-semibold text-foreground"
                  style={{ borderColor: 'var(--sn-border)' }}>
                  All Skills
                </div>
                {SKILL_KEYS.map((key, i) => {
                  const score = data?.current
                    ? (data.current as unknown as Record<string, number>)[key] ?? 0
                    : 0;
                  const prevScore = data?.previous
                    ? (data.previous as unknown as Record<string, number>)[key] ?? 0
                    : null;
                  const delta = prevScore != null ? score - prevScore : null;
                  const color = scoreColor(score);
                  return (
                    <motion.div
                      key={key}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center gap-3 px-4 py-3 border-b last:border-0"
                      style={{ borderColor: 'var(--sn-border)' }}
                    >
                      <span className="w-24 text-sm text-muted-foreground">{SKILL_LABELS[key]}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-muted/50 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: color }}
                          initial={{ width: 0 }}
                          animate={{ width: `${score}%` }}
                          transition={{ delay: i * 0.05 + 0.2, duration: 0.5 }}
                        />
                      </div>
                      <span className="w-10 text-right text-sm font-semibold"
                        style={{ color: score > 0 ? 'var(--sn-text-1)' : 'var(--sn-text-3)' }}>
                        {score > 0 ? score.toFixed(0) : '—'}
                      </span>
                      {delta != null && delta !== 0 && (
                        <span className="w-12 text-right text-xs font-medium"
                          style={{ color: delta > 0 ? 'var(--sn-green)' : 'var(--sn-chart-negative)' }}>
                          {delta > 0 ? '+' : ''}{delta.toFixed(1)}
                        </span>
                      )}
                      {(delta === null || delta === 0) && (
                        <span className="w-12 text-right text-xs" style={{ color: 'var(--sn-text-3)' }}>—</span>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* 8-card grid */}
            {!isLoading && data?.current && (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-widest -mb-6"
                  style={{ color: 'var(--sn-text-3)' }}>
                  Skill breakdown
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {SKILL_KEYS.map((key, i) => {
                    const score = (data.current as unknown as Record<string, number>)[key] ?? 0;
                    const prevScore = data.previous
                      ? (data.previous as unknown as Record<string, number>)[key] ?? 0
                      : null;
                    return (
                      <SkillCard
                        key={key}
                        label={SKILL_LABELS[key]}
                        score={score}
                        prev={prevScore}
                        delay={i * 0.04}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {/* ── Trend chart ── */}
        {!isLoading && data?.history && data.history.length > 1 && (
          <div className="rounded-2xl p-6 border" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-foreground">Skill History</h2>
              <div className="flex flex-wrap gap-1">
                {SKILL_KEYS.map(key => (
                  <button
                    key={key}
                    onClick={() => toggleSkill(key)}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all"
                    style={{
                      borderColor: activeSkills.includes(key) ? 'var(--sn-red)' : 'var(--sn-border)',
                      background: activeSkills.includes(key) ? 'var(--sn-red-soft)' : 'transparent',
                      color: activeSkills.includes(key) ? 'var(--sn-red)' : 'var(--sn-text-2)',
                    }}
                  >
                    {SKILL_LABELS[key]}
                  </button>
                ))}
              </div>
            </div>
            <SkillHistoryChart history={data.history} activeSkills={activeSkills} />
          </div>
        )}

        {/* ── More insights ── */}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest mb-3"
            style={{ color: 'var(--sn-text-3)' }}>
            More insights
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                icon: FileText,
                title: 'Weekly Performance Report',
                desc: 'Your CCS trend, top win, and one thing to fix this week.',
                href: '/reports/weekly',
                accent: 'var(--sn-blue)',
              },
              {
                icon: Award,
                title: 'Certifications',
                desc: 'Earn badges that prove your sales skills to managers and teams.',
                href: '/certifications',
                accent: 'var(--sn-gold)',
              },
            ].map(({ icon: Icon, title, desc, href, accent }) => (
              <button
                key={href}
                onClick={() => router.push(href)}
                className="group flex items-center gap-4 rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5"
                style={{ background: 'var(--sn-bg-card)', border: `1px solid ${accent}20` }}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ background: `${accent}15` }}>
                  <Icon className="w-5 h-5" style={{ color: accent }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">{title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0 opacity-40 group-hover:opacity-70 transition-opacity" />
              </button>
            ))}
          </div>
        </div>

      </div>
    </AppShell>
  );
}
