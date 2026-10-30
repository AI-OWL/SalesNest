import { api, getAuthToken } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type ReactionCounts = { fire: number; clutch: number; learned: number; like: number };

export type MediaItem = {
  type: 'image' | 'video';
  url: string;
  caption?: string | null;
  order_index: number;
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
  share_count: number;
  shared_by_me: boolean;
  my_share_quote: string | null;
  entity_tags: EntityTag[];
  /** Validated mentions only. Any other "@word" in the text stays plain text. */
  mentions: Mention[];
  /** What the shared news item said at the time it was shared. */
  news?: NewsCard | null;
  can_delete: boolean;
  can_engage: boolean;
  created_at: string;
};

export type NewsKind = 'market' | 'company' | 'store';

export type NewsLens = 'all' | 'industry' | 'company' | 'store';

export type NewsRef = { kind: NewsKind; id: string };

export type NewsCard = {
  kind: NewsKind;
  id: string;
  lens: string;
  lens_label: string;
  subject: string;
  headline: string;
  summary: string;
  category_label?: string | null;
  source_name?: string | null;
  source_url?: string | null;
  at?: string | null;
};

export type NewsItem = NewsCard & { at: string; drop_count: number };

export type NewsPage = {
  lens: NewsLens;
  configured: boolean;
  subject: string;
  items: NewsItem[];
  next_cursor: string | null;
  has_more: boolean;
};

export type Mention = { user_id: string; handle: string };

export type Dealer = { id: string; name: string };

export type EntityTagType = 'company' | 'domain';

export type EntityTag = { entity_type: EntityTagType; entity_id: string };

export type Trend = { entity_type: EntityTagType; entity_id: string; mention_count: number };

export type Topic = { hashtag: string; mention_count: number };

export type HubType = EntityTagType | 'hashtag';

export type Hub = {
  entity_type: HubType;
  entity_id: string;
  mention_count_30d: number;
  tracking: boolean;
  can_track: boolean;
  drops: Drop[];
  next_cursor: string | null;
  has_more: boolean;
};

export type Teammate = { id: string; name: string; handle?: string | null };

export type ReportTarget = 'post' | 'comment';

export type ReportStatus = 'pending' | 'reviewed' | 'actioned';

export type AdminReport = {
  id: string;
  target_type: ReportTarget;
  target_id: string;
  post_id: string;
  reason: string;
  status: ReportStatus;
  reporter_name: string;
  author_name: string;
  dealership_name: string;
  text: string;
  content_removed: boolean;
  created_at: string;
  reviewed_at: string | null;
};

export type FeedPage = {
  drops: Drop[];
  next_cursor: string | null;
  has_more: boolean;
  can_write: boolean;
  writing_on: string | null;
  cross_dealership: boolean;
  needs_assignment: boolean;
  dealers: Dealer[];
};

export type MediaUpload = { type: 'image' | 'video'; url: string; duration_sec?: number; caption?: string | null };

export type Reply = {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  /** Null once the Reply is removed; the row stays so the Replies under it keep their place. */
  author_id: string | null;
  author_name: string;
  author_role?: string;
  author_xp?: number;
  text: string;
  safety_status: string;
  is_deleted: boolean;
  like_count: number;
  liked_by_me: boolean;
  mentions?: Mention[];
  can_delete: boolean;
  created_at: string;
};

export type LikeableType = 'post' | 'comment';

export type Share = {
  post_id: string;
  sharer_id: string;
  quote_comment: string | null;
  share_count: number;
  created_at: string;
  updated_at: string;
};

export type SharedDrop = { share: Share; drop: Drop };

export type Thread = { drop: Drop; replies: Reply[]; can_write: boolean; cross_dealership: boolean };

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

async function unwrap<T>(pending: Promise<{ data: T | null; error: string | null }>): Promise<T> {
  const result = await pending;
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

export function listDrops(cursor?: string, authorId?: string, view: FeedView = 'floor', about?: NewsRef) {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  if (authorId) params.set('author_id', authorId);
  if (view !== 'floor') params.set('view', view);
  if (about) {
    params.set('news_kind', about.kind);
    params.set('news_id', about.id);
  }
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

export function searchDrops(query: string) {
  return unwrap(api.get<{ query: string; drops: Drop[] }>(`/api/feed/search?q=${encodeURIComponent(query)}`));
}

export type Trends = { hours: number; trends: Trend[]; topics: Topic[] };

export function fetchTrends(hours = 48) {
  return unwrap(api.get<Trends>(`/api/feed/trends?hours=${hours}`));
}

export function forYou() {
  return unwrap(api.get<FeedPage>('/api/feed/timeline/for-you'));
}

export function entityHub(type: HubType, id: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return unwrap(api.get<Hub>(`/api/feed/entities/${type}/${encodeURIComponent(id)}${query}`));
}

export type UserProfile = {
  user_id: string;
  name: string;
  handle: string | null;
  is_following: boolean;
  can_track: boolean;
  drops: Drop[];
  next_cursor: string | null;
  has_more: boolean;
};

/** Only Drops on dealers the viewer shares; 404 when the viewer shares none with this person. */
export function userProfile(userId: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return unwrap(api.get<UserProfile>(`/api/feed/users/${userId}/profile${query}`));
}

export function reportContent(targetType: ReportTarget, targetId: string, reason: string) {
  return unwrap(
    api.post<{ id: string; status: ReportStatus }>('/api/feed/reports', {
      target_type: targetType,
      target_id: targetId,
      reason,
    }),
  );
}

export function adminReports(status: ReportStatus = 'pending') {
  return unwrap(api.get<{ reports: AdminReport[] }>(`/api/feed/admin/reports?status=${status}`));
}

export function actionReport(reportId: string) {
  return done(api.post(`/api/feed/admin/reports/${reportId}/action`, {}));
}

export function dismissReport(reportId: string) {
  return done(api.post(`/api/feed/admin/reports/${reportId}/dismiss`, {}));
}

export function searchPeople(query: string) {
  return unwrap(api.get<{ teammates: Teammate[] }>(`/api/feed/people?q=${encodeURIComponent(query)}`));
}

export function getThread(dropId: string) {
  return unwrap(api.get<Thread>(`/api/feed/drops/${dropId}`));
}

export function createDrop(body: {
  raw_text: string;
  drop_type: string;
  dealership_id?: string;
  win_tag: string;
  media: MediaUpload[];
  tagged_user_ids: string[];
  entity_tags?: EntityTag[];
  reply_audience: 'floor' | 'tracked' | 'managers';
  news_ref?: NewsRef;
}) {
  return unwrap(api.post<Drop>('/api/feed/drops', body));
}

/** Market, company, and store news for the viewer's own dealers. Pages are merged on the server. */
export function newsPage(lens: NewsLens = 'all', cursor?: string, limit = 10) {
  const params = new URLSearchParams({ lens, limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  return unwrap(api.get<NewsPage>(`/api/pulse/news?${params.toString()}`));
}

export function newsItem(kind: NewsKind, id: string) {
  return unwrap(api.get<NewsItem>(`/api/pulse/news/${kind}/${encodeURIComponent(id)}`));
}

export type NewsSource = { name: string; url: string | null };

/** The item told as a long post. generated is false when only the original headline and summary were available. */
export type NewsExplain = {
  id: string;
  kind: NewsKind;
  headline: string;
  post: string[];
  key_points: string[];
  why_it_matters: string;
  talking_point: string;
  sources: NewsSource[];
  generated: boolean;
};

export function newsExplain(kind: NewsKind, id: string) {
  return unwrap(api.get<NewsExplain>(`/api/pulse/news/${kind}/${encodeURIComponent(id)}/explain`, { timeoutMs: 90_000 }));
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

async function done(pending: Promise<{ error: string | null }>): Promise<void> {
  const result = await pending;
  if (result.error) {
    throw new Error(result.error);
  }
}

export type FollowEntityType = 'user' | 'company' | 'domain';

export type Follow = { entity_type: FollowEntityType; entity_id: string; created_at: string };

export function followEntity(entityType: FollowEntityType, entityId: string) {
  return unwrap(api.post<Follow>('/api/feed/follows', { entity_type: entityType, entity_id: entityId }));
}

export function unfollowEntity(entityType: FollowEntityType, entityId: string) {
  return done(api.delete(`/api/feed/follows/${entityType}/${encodeURIComponent(entityId)}`));
}

export function listFollows() {
  return unwrap(api.get<{ follows: Follow[] }>('/api/feed/follows'));
}

export function trackUser(userId: string) {
  return followEntity('user', userId);
}

export function untrackUser(userId: string) {
  return unfollowEntity('user', userId);
}

export function likeEntity(likeableType: LikeableType, likeableId: string) {
  return unwrap(
    api.post<{ liked: boolean; like_count: number }>('/api/feed/likes', {
      likeable_type: likeableType,
      likeable_id: likeableId,
    }),
  );
}

export function unlikeEntity(likeableType: LikeableType, likeableId: string) {
  return done(api.delete(`/api/feed/likes/${likeableType}/${likeableId}`));
}

export function sharePost(postId: string, quoteComment: string | null) {
  return unwrap(api.post<Share>('/api/feed/shares', { post_id: postId, quote_comment: quoteComment }));
}

export function updateShareNote(postId: string, quoteComment: string | null) {
  return unwrap(api.patch<Share>(`/api/feed/shares/${postId}`, { quote_comment: quoteComment }));
}

export function unsharePost(postId: string) {
  return done(api.delete(`/api/feed/shares/${postId}`));
}

export function listUserShares(userId: string) {
  return unwrap(api.get<{ items: SharedDrop[] }>(`/api/feed/users/${userId}/shares`));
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

export function trackedPeople() {
  return unwrap(api.get<{ teammates: Teammate[] }>('/api/feed/people/tracked'));
}

export type SuggestedPerson = Teammate & { recent_drops: number };

/** Teammates the viewer does not Track yet, busiest Drop posters first. */
export function suggestedPeople(limit = 3) {
  return unwrap(api.get<{ people: SuggestedPerson[] }>(`/api/feed/people/suggested?limit=${limit}`));
}

export function teammates() {
  return unwrap(api.get<{ teammates: Teammate[] }>('/api/feed/teammates'));
}

export function visibility() {
  return unwrap(api.get<Visibility>('/api/feed/visibility'));
}

export function setVisibility(enabled: boolean) {
  return unwrap(api.patch<Visibility>('/api/feed/visibility', { enabled }));
}

function putWithProgress(
  target: string,
  file: File,
  token: string | null,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', target);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
      } else {
        reject(new Error('That photo or video cannot go on the floor.'));
      }
    };
    xhr.onerror = () => reject(new Error('The upload did not finish. Check your connection and try again.'));
    xhr.send(file);
  });
}

export async function uploadFloorMedia(
  file: File,
  options: { dealershipId?: string; durationSec?: number; caption?: string; onProgress?: (fraction: number) => void } = {},
): Promise<MediaUpload> {
  const kind = file.type.startsWith('video/') ? 'video' : 'image';
  const params = new URLSearchParams({ kind, content_type: file.type || 'application/octet-stream' });
  if (options.dealershipId) params.set('dealership_id', options.dealershipId);
  const ticket = await unwrap(api.get<{ upload_url: string; media_url: string }>(`/api/feed/upload-url?${params}`));
  const token = await getAuthToken();
  const target = ticket.upload_url.startsWith('http') ? ticket.upload_url : `${API_URL}${ticket.upload_url}`;
  await putWithProgress(target, file, token, options.onProgress);
  const caption = options.caption?.trim();
  return {
    type: kind,
    url: ticket.media_url,
    duration_sec: kind === 'video' ? options.durationSec : undefined,
    caption: caption || null,
  };
}

export { API_URL };
