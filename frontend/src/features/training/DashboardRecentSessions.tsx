'use client';

import { api } from '@/lib/api/authFetch';
import {
  type RecentSessionDurationInput,
  recentSessionDurationSeconds,
} from '@/features/training/recentSessionDuration';

export interface DashboardSessionItem {
  id: string;
  name: string;
  company: string;
  score: number | null;
  xpEarned: number;
  date: string;
  duration: number;
}

function scoreColor(score: number | null): string {
  if (score === null) return 'var(--sn-text-3)';
  if (score >= 75) return 'var(--sn-green)';
  if (score >= 50) return 'var(--sn-gold)';
  return 'var(--sn-red)';
}

function formatDashboardDuration(seconds: number): string {
  if (!seconds || seconds < 60) return '< 1m';
  const m = Math.floor(seconds / 60);
  return `${m}m`;
}

function formatDashboardDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function initialsFromSessionName(name: string): string {
  const s = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return s || '?';
}

type LeadRow = Record<string, unknown>;

export function mapRawTrainingSessionToDashboardItem(
  s: Record<string, unknown>,
  leadsMap: Map<string, LeadRow>,
): DashboardSessionItem {
  const leadId = s.lead_id != null ? String(s.lead_id) : '';
  const lead = leadId ? leadsMap.get(leadId) : undefined;
  const meta = (s.metadata || {}) as Record<string, unknown>;
  const leadSource =
    (typeof s.lead_source === 'string' ? s.lead_source : '') ||
    (lead && typeof lead.source === 'string' ? lead.source : '');
  const isPlayground = meta.mode === 'playground' && !s.lead_id;
  const isAiPracticeLead = Boolean(s.lead_id) && leadSource === 'ai_practice';

  let name: string;
  let company: string;
  if (isPlayground) {
    name =
      typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
        ? String(meta.scenario_title).trim()
        : 'AI Practice Session';
    company = 'AI Practice';
  } else if (isAiPracticeLead) {
    name =
      typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
        ? String(meta.scenario_title).trim()
        : typeof s.lead_display_name === 'string' && s.lead_display_name.trim()
          ? s.lead_display_name.trim()
          : 'AI Practice Session';
    company = 'AI Practice';
  } else if (s.lead_id) {
    name =
      (typeof s.lead_display_name === 'string' && s.lead_display_name.trim()) ||
      (lead && typeof lead.full_name === 'string' && lead.full_name) ||
      (lead && typeof lead.first_name === 'string'
        ? `${lead.first_name} ${typeof lead.last_name === 'string' ? lead.last_name : ''}`.trim()
        : null) ||
      'Lead Session';
    company =
      (typeof s.lead_company_name === 'string' && s.lead_company_name.trim()) ||
      (lead && typeof lead.company_name === 'string' && lead.company_name) ||
      'Company';
  } else {
    name =
      typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
        ? String(meta.scenario_title).trim()
        : 'AI Practice Session';
    company = 'AI Practice';
  }

  const rawScore = s.overall_score ?? s.score;
  const numericScore = typeof rawScore === 'number' ? rawScore : null;

  const durationInput = s as unknown as RecentSessionDurationInput;

  return {
    id: String(s.session_id ?? s.id),
    name,
    company,
    score: numericScore != null && numericScore > 0 ? Math.round(numericScore) : null,
    xpEarned: numericScore ? Math.min(150, Math.round(numericScore * 0.75)) : 0,
    date: String(s.created_at ?? s.started_at ?? new Date().toISOString()),
    duration: recentSessionDurationSeconds(durationInput),
  };
}

export async function fetchDashboardRecentSessionItems(
  limit: number,
): Promise<DashboardSessionItem[]> {
  const sessionsResult = await api.get<unknown>(`/api/training/sessions?limit=${limit}`);
  const data = sessionsResult.data;
  const sessionsArray = Array.isArray(data)
    ? data
    : data &&
        typeof data === 'object' &&
        data !== null &&
        'sessions' in data &&
        Array.isArray((data as { sessions: unknown }).sessions)
      ? (data as { sessions: Record<string, unknown>[] }).sessions
      : [];
  const limited = sessionsArray.slice(0, limit);

  const leadIds = [
    ...new Set(
      limited
        .filter((row) => row.lead_id != null && row.lead_id !== '')
        .map((row) => String(row.lead_id)),
    ),
  ];
  const leadsMap = new Map<string, LeadRow>();
  if (leadIds.length > 0) {
    try {
      const batch = await api.get<{ leads?: Record<string, LeadRow> }>(
        `/api/intelligence/leads/batch?ids=${leadIds.join(',')}`,
      );
      Object.entries(batch.data?.leads ?? {}).forEach(([id, row]) => leadsMap.set(id, row));
    } catch {
      /* silent */
    }
  }

  return limited.map((row) => mapRawTrainingSessionToDashboardItem(row, leadsMap));
}

export function DashboardSessionRow({
  session,
  onClick,
}: {
  session: DashboardSessionItem;
  onClick: () => void;
}) {
  const initials = initialsFromSessionName(session.name);
  const isUnscored = session.score === null || session.score === 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-all duration-150 group"
      style={{ background: 'transparent' }}
      onMouseOver={(e) => {
        e.currentTarget.style.background = 'var(--sn-bg-elevated)';
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-white"
        style={{ background: 'var(--sn-red)' }}
      >
        {initials}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground truncate">{session.name}</p>
        <p className="text-[11px] truncate" style={{ color: 'var(--sn-text-3)' }}>
          {session.company} · {formatDashboardDate(session.date)} ·{' '}
          {formatDashboardDuration(session.duration)}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        {isUnscored ? (
          <p className="text-xs font-medium" style={{ color: 'var(--sn-text-3)' }}>
            Unscored
          </p>
        ) : (
          <p className="text-sm font-bold" style={{ color: scoreColor(session.score) }}>
            {session.score}%
          </p>
        )}
        <p className="text-[10px] font-semibold mt-0.5" style={{ color: 'var(--sn-gold)' }}>
          +{session.xpEarned} XP
        </p>
      </div>
    </button>
  );
}
