import { api, getAuthToken } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type ReactionCounts = { fire: number; clutch: number; learned: number; like: number };

export type MediaItem = {
  type: 'image' | 'video';
  url: string;
  thumbnail_url?: string | null;
  width?: number | null;
  height?: number | null;
  duration_sec?: number | null;
  approved: boolean;
};

export type Drop = {
  id: string;
  author_id: string;
  author_name: string;
  author_role: string;
  author_xp: number;
  dealership_id: string;
  dealership_name: string;
  drop_type: string;
  text: string;
  media: MediaItem[];
  win_tag: string;
  win_tag_label: string;
  reply_audience?: 'floor' | 'tracked' | 'managers';
  safety_status: string;
  reply_count: number;
  reaction_counts: ReactionCounts;
  my_reactions: string[];
  can_delete: boolean;
  can_engage: boolean;
  created_at: string;
};

export type FeedPage = {
  drops: Drop[];
  next_cursor: string | null;
  can_write: boolean;
  writing_on: string | null;
  cross_dealership: boolean;
  needs_rooftop: boolean;
};

export type Reply = {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  author_id: string;
  author_name: string;
  author_role?: string;
  author_xp?: number;
  text: string;
  safety_status: string;
  can_delete: boolean;
  created_at: string;
};

export type Thread = { drop: Drop; replies: Reply[]; can_write: boolean };

export type LedgerEntry = {
  id: string;
  delta: number;
  source_type: string;
  reason: string;
  created_at: string;
};

export type CredView = {
  user_id: string;
  name: string;
  total: number;
  entries: LedgerEntry[];
  tracking: boolean;
  can_track: boolean;
  can_give_cred: boolean;
};

export type CredRules = {
  points_by_reason: Record<string, number>;
  reason_labels: Record<string, string>;
};

export type RecognitionRow = {
  id: string;
  given_by_name: string;
  given_to_name: string;
  reason_label: string;
  cred_points: number;
  created_at: string;
  flagged_concentration: boolean;
};

export type RecognitionAudit = {
  rows: RecognitionRow[];
  flags: { given_by_name: string; recipient_names: string[]; share: number; window_count: number }[];
};

export type QueueItem = {
  id: string;
  target_type: 'drop' | 'reply';
  author_name: string;
  text: string;
  waiting_minutes: number | null;
  dealership_name: string;
};

export type Visibility = { cross_dealership_visibility: boolean; can_configure: boolean };

async function unwrap<T>(result: { data: T | null; error: string | null }): Promise<T> {
  if (result.error || result.data == null) {
    throw new Error(result.error || 'The floor did not answer.');
  }
  return result.data;
}

export type FeedView = 'floor' | 'mine' | 'reacted' | 'tracking' | 'saved';

export type FloorBrief = {
  company_name: string;
  industry: string;
  industry_notes: { title: string; detail: string }[];
  company_notes: { title: string; detail: string }[];
};

export function listDrops(cursor?: string, authorId?: string, view: FeedView = 'floor') {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  if (authorId) params.set('author_id', authorId);
  if (view !== 'floor') params.set('view', view);
  const query = params.toString();
  return unwrap(api.get<FeedPage>(`/api/feed/drops${query ? `?${query}` : ''}`));
}

export function removeDrop(dropId: string) {
  return unwrap(api.delete(`/api/feed/drops/${dropId}`));
}

export function removeReply(dropId: string, replyId: string) {
  return unwrap(api.delete(`/api/feed/drops/${dropId}/replies/${replyId}`));
}

export function shapeDrop(rawText: string) {
  return unwrap(api.post<{ text: string; flagged: boolean; reason: string }>('/api/feed/shape', { raw_text: rawText }));
}

export function floorBrief() {
  return unwrap(api.get<FloorBrief>('/api/feed/brief'));
}

export function searchPeople(query: string) {
  return unwrap(api.get<{ teammates: { id: string; name: string }[] }>(`/api/feed/people?q=${encodeURIComponent(query)}`));
}

export function getThread(dropId: string) {
  return unwrap(api.get<Thread>(`/api/feed/drops/${dropId}`));
}

export function createDrop(body: {
  raw_text: string;
  drop_type: string;
  win_tag: string;
  media: { type: 'image' | 'video'; url: string; duration_sec?: number }[];
  tagged_user_ids: string[];
  reply_audience: 'floor' | 'tracked' | 'managers';
}) {
  return unwrap(api.post<Drop>('/api/feed/drops', body));
}

export function createReply(dropId: string, rawText: string, parentId?: string) {
  return unwrap(
    api.post<Reply>(`/api/feed/drops/${dropId}/replies`, {
      raw_text: rawText,
      parent_comment_id: parentId ?? null,
    }),
  );
}

export function addReaction(dropId: string, reactionType: string) {
  return unwrap(api.post<Drop>(`/api/feed/drops/${dropId}/reactions`, { reaction_type: reactionType }));
}

export function removeReaction(dropId: string, reactionType: string) {
  return unwrap(api.delete<Drop>(`/api/feed/drops/${dropId}/reactions/${reactionType}`));
}

export function trackUser(userId: string) {
  return unwrap(api.post(`/api/feed/users/${userId}/track`, {}));
}

export function untrackUser(userId: string) {
  return unwrap(api.delete(`/api/feed/users/${userId}/track`));
}

export function credFor(userId: string) {
  return unwrap(api.get<CredView>(`/api/feed/users/${userId}/cred`));
}

export function credRules() {
  return unwrap(api.get<CredRules>('/api/feed/cred-rules'));
}

export function giveCred(body: { given_to: string; reason_tag: string; note?: string; client_key: string }) {
  return unwrap(api.post('/api/feed/recognitions', body));
}

export function recognitionAudit() {
  return unwrap(api.get<RecognitionAudit>('/api/feed/recognitions'));
}

export function moderationQueue() {
  return unwrap(api.get<{ items: QueueItem[] }>('/api/feed/moderation'));
}

export function moderateItem(targetType: string, id: string, decision: 'approve' | 'reject', reason: string) {
  return unwrap(api.post(`/api/feed/moderation/${targetType}/${id}`, { decision, reason }));
}

export function teammates() {
  return unwrap(api.get<{ teammates: { id: string; name: string }[] }>('/api/feed/teammates'));
}

export function visibility() {
  return unwrap(api.get<Visibility>('/api/feed/visibility'));
}

export function setVisibility(enabled: boolean) {
  return unwrap(api.patch<Visibility>('/api/feed/visibility', { enabled }));
}

export async function uploadFloorMedia(file: File, durationSec?: number): Promise<{ type: 'image' | 'video'; url: string; duration_sec?: number }> {
  const kind = file.type.startsWith('video/') ? 'video' : 'image';
  const ticket = await unwrap(
    api.get<{ upload_url: string; media_url: string }>(
      `/api/feed/upload-url?kind=${kind}&content_type=${encodeURIComponent(file.type || 'application/octet-stream')}`,
    ),
  );
  const token = await getAuthToken();
  const target = ticket.upload_url.startsWith('http') ? ticket.upload_url : `${API_URL}${ticket.upload_url}`;
  const response = await fetch(target, {
    method: 'PUT',
    headers: {
      Authorization: token ? `Bearer ${token}` : '',
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!response.ok) {
    throw new Error('That photo or video cannot go on the floor.');
  }
  return {
    type: kind,
    url: ticket.media_url,
    duration_sec: kind === 'video' ? durationSec : undefined,
  };
}

export { API_URL };
