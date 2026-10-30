import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import type {
  AchievementItem,
  GamificationSummary,
  UserActivityResponse,
} from '@/features/gamification/api';

export type RepProfileKpiName = 'Total XP' | 'Sessions' | 'Avg call score' | 'Badges';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildRepProfileKpiPanels(input: {
  summary: GamificationSummary | null;
  achievements: AchievementItem[];
  activity: UserActivityResponse | null;
}): Record<RepProfileKpiName, NumberBreakdown> {
  const g = input.summary;
  const xp = g?.xp_total ?? 0;
  const level = g?.level ?? 1;
  const inLevel = g?.xp_in_level ?? 0;
  const toNext = Math.max(g?.xp_to_next ?? 0, 1);
  const sessions = g?.total_sessions ?? 0;
  const avg = g?.average_score ?? 0;
  const best = g?.best_score ?? 0;
  const streak = g?.streak_current ?? 0;
  const longest = Math.max(g?.streak_longest ?? 0, input.activity?.max_streak ?? 0);
  const activeDays = input.activity?.total_active_days ?? null;

  const unlocked = input.achievements.filter((a) => a.unlocked);
  const locked = input.achievements.filter((a) => !a.unlocked);
  const closest = [...locked]
    .filter((a) => a.max_progress > 0)
    .sort((a, b) => b.progress / b.max_progress - a.progress / a.max_progress)[0];

  const practice = { label: 'Start practice', href: '/training' };
  const base = { outlook: [], outlookUnit: '' } satisfies Pick<NumberBreakdown, 'outlook' | 'outlookUnit'>;

  return {
    'Total XP': {
      ...base,
      title: 'Total XP',
      accent: 'sky',
      headline: `${xp.toLocaleString()} XP`,
      comparison: `Level ${level} · ${Math.round((inLevel / toNext) * 100)}% to level ${level + 1}${g?.rank ? ` · #${g.rank} on your team` : ''}`,
      people: [],
      actions: [practice, { label: 'Open leaderboard', href: '/hatch/learn/leaderboard' }],
      bottleneck: null,
      impact: 'XP comes from scored practice and daily activity. More XP raises your level and your rank.',
      segments: [
        {
          label: `Level ${level} progress`,
          value: inLevel,
          max: toNext,
          detail: `${inLevel.toLocaleString()} / ${toNext.toLocaleString()}`,
        },
      ],
    },
    Sessions: {
      ...base,
      title: 'Sessions',
      accent: 'violet',
      headline: plural(sessions, 'session'),
      comparison:
        streak > 0 ? `${streak}-day streak · longest ${longest} days` : `Longest streak ${longest} days`,
      people: [],
      actions: [practice, { label: 'Open history', href: '/hatch/learn/history' }],
      bottleneck: streak === 0 && sessions > 0 ? 'No active streak. Practice today to start one.' : null,
      impact:
        activeDays != null
          ? `${plural(activeDays, 'active day')} in the past year.`
          : 'Each scored practice run counts as a session.',
      segments: [
        { label: 'Current streak', value: streak, max: Math.max(longest, streak, 1), detail: `${streak}d` },
        { label: 'Longest streak', value: longest, max: Math.max(longest, streak, 1), detail: `${longest}d` },
      ],
    },
    'Avg call score': {
      ...base,
      title: 'Average call score',
      accent: 'emerald',
      headline: sessions > 0 ? `${avg}/100` : 'No score yet',
      comparison: best > 0 ? `Best ${best}/100 across ${plural(sessions, 'session')}` : 'Finish a scored practice run',
      people: [],
      actions: [practice, { label: 'Open analytics', href: '/hatch/learn/analytics' }],
      bottleneck: sessions > 0 && avg < 70 ? `Your average is under 70. Replay your lowest scenario.` : null,
      impact:
        best > 0 && avg > 0
          ? `Your best is ${best - avg} points above your average.`
          : null,
      segments:
        sessions > 0
          ? [
              { label: 'Average', value: avg, max: 100, detail: `${avg}/100` },
              { label: 'Best', value: best, max: 100, detail: `${best}/100` },
            ]
          : [],
    },
    Badges: {
      ...base,
      title: 'Badges',
      accent: 'amber',
      headline: `${unlocked.length} of ${input.achievements.length}`,
      comparison: input.achievements.length
        ? `${Math.round((unlocked.length / input.achievements.length) * 100)}% unlocked`
        : 'Earn your first badge',
      people: [
        ...unlocked.slice(0, 5).map((a) => ({ id: a.code, name: a.title, detail: 'Unlocked' })),
        ...locked
          .filter((a) => a.max_progress > 0)
          .sort((a, b) => b.progress / b.max_progress - a.progress / a.max_progress)
          .slice(0, 5)
          .map((a) => ({ id: a.code, name: a.title, detail: `${a.progress}/${a.max_progress}` })),
      ],
      actions: [{ label: 'View badges', href: '#achievements' }],
      bottleneck: closest ? `Closest next badge: ${closest.title} (${closest.progress}/${closest.max_progress})` : null,
      impact: closest?.description ?? null,
      segments: locked
        .filter((a) => a.max_progress > 0)
        .sort((a, b) => b.progress / b.max_progress - a.progress / a.max_progress)
        .slice(0, 5)
        .map((a) => ({
          label: a.title,
          value: a.progress,
          max: a.max_progress,
          detail: `${a.progress}/${a.max_progress}`,
        })),
    },
  };
}
