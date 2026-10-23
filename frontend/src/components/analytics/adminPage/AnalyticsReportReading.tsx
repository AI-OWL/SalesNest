'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';

export type ReportConversation = {
  id: string;
  repName: string | null;
  title: string;
  prospectName: string | null;
  practicedAt: string | null;
  score: number | null;
  why: string;
  improve: string;
};

const ALL = 'all';

function formatWhen(iso: string | null): string {
  if (!iso) return '';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  return t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function mapReportConversations(
  rows: VoiceLiveAnalyticsPayload['recent_conversations'],
): ReportConversation[] {
  return (rows ?? []).map((row) => ({
    id: row.session_id,
    repName: row.rep_name?.trim() || null,
    title: row.title?.trim() || 'Practice',
    prospectName: row.prospect_name?.trim() || null,
    practicedAt: row.practiced_at ?? null,
    score: row.score ?? null,
    why: row.why?.trim() || '',
    improve: row.improve?.trim() || '',
  }));
}

function conversationLabel(row: ReportConversation): string {
  const when = formatWhen(row.practicedAt);
  const who = row.repName || 'Rep';
  const bits = [when, who, row.title].filter(Boolean);
  return bits.join(' · ');
}

/** Optional conversation focus for voice drill-down (team tab). */
export function AnalyticsReportReading({
  conversations,
  selectedId,
  onSelect,
}: {
  conversations: ReportConversation[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  if (conversations.length === 0) return null;

  return (
    <div className="flex justify-end">
      <Select
        value={selectedId ?? ALL}
        onValueChange={(value) => onSelect(value === ALL ? null : value)}
      >
        <SelectTrigger className="h-9 w-full sm:w-[min(100%,22rem)]" aria-label="Conversation">
          <SelectValue placeholder="All conversations" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All conversations</SelectItem>
          {conversations.map((row) => (
            <SelectItem key={row.id} value={row.id}>
              {conversationLabel(row)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
