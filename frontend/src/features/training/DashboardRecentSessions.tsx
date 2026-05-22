'use client';

import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import {
  type RecentSessionDurationInput,
  recentSessionDurationSeconds,
} from '@/features/training/recentSessionDuration';
import {
  type SessionAvatarKind,
  sessionAvatarClassName,
} from '@/features/training/sessionAvatarTokens';

export interface DashboardSessionItem {
  id: string;
  name: string;
  company: string;
  score: number | null;
  xpEarned: number;
  date: string;
  duration: number;
  /** Drives avatar color: lead library cyan vs AI sky */
  kind: SessionAvatarKind;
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
  const hasRealLeadId = s.lead_id != null && String(s.lead_id).trim() !== '';

  let kind: SessionAvatarKind;
  if (isPlayground || isAiPracticeLead || !hasRealLeadId) {
    kind = 'ai';
  } else {
    kind = 'lead';
  }

  let name: string;
  let company: string;
  if (isPlayground) {
    name =
      typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
        ? String(meta.scenario_title).trim()
        : 'Hatch Practice Session';
    company = 'Hatch Practice';
  } else if (isAiPracticeLead) {
    name =
      typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
        ? String(meta.scenario_title).trim()
        : typeof s.lead_display_name === 'string' && s.lead_display_name.trim()
          ? s.lead_display_name.trim()
          : 'Hatch Practice Session';
    company = 'Hatch Practice';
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
        : 'Hatch Practice Session';
    company = 'Hatch Practice';
  }

  const rawScore = s.overall_score ?? s.score;
  const numericScore = typeof rawScore === 'number' ? rawScore : null;

  const durationInput = s as unknown as RecentSessionDurationInput;

  return {
    id: String(s.session_id ?? s.id),
    name,
    company,
    kind,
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
      className="session-dash-row w-full flex items-center gap-3 rounded-[10px] py-2.5 px-3 -mx-3 text-left transition-colors duration-150"
      style={{
        transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      <div
        className={cn(
          'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs',
          sessionAvatarClassName(session.kind),
        )}
      >
        {initials}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{session.name}</p>
        <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--sn-dash-text-tertiary, var(--sn-text-3))' }}>
          {session.company} · {formatDashboardDate(session.date)} ·{' '}
          {formatDashboardDuration(session.duration)}
        </p>
      </div>
      <div className="flex flex-col items-end flex-shrink-0 gap-0.5">
        {isUnscored ? (
          <>
            <span className="text-[13px] font-medium" style={{ color: 'var(--sn-dash-text-tertiary, var(--sn-text-3))' }}>
              Unscored
            </span>
            <span className="text-[11px]" style={{ color: 'var(--sn-dash-text-tertiary, var(--sn-text-3))' }}>
              No XP yet
            </span>
          </>
        ) : (
          <>
            <span
              className="text-sm font-semibold tabular-nums"
              style={{ color: 'var(--sn-dash-brand, var(--sn-red))' }}
            >
              {session.score}%
            </span>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--sn-dash-text-xp, var(--sn-gold))' }}>
              +{session.xpEarned} XP
            </span>
          </>
        )}
      </div>
    </button>
  );
}
