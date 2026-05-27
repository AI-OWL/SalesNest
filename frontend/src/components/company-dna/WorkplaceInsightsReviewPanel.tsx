'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, Pencil, Trash2, Sparkles } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  listWorkplaceIntelligenceRuns,
  resumeWorkplaceIntelligenceRun,
} from '@/features/workplace/api';
import type { CurriculumProposalDraft, WorkplaceIntelligenceRun } from '@/features/workplace/types';
import { HATCH_COMMAND_DEEP_TILE_CLASS } from '@/components/hatch/hatchUiTokens';

function isPendingReview(status: string) {
  return status === 'pending_review' || status === 'awaiting_review';
}

function formatWhen(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function WorkplaceInsightsReviewPanel() {
  const getToken = useAuthStore((s) => s.getToken);
  const [runs, setRuns] = useState<WorkplaceIntelligenceRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<CurriculumProposalDraft[]>([]);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listWorkplaceIntelligenceRuns({ token, limit: 30 });
      setRuns(data.runs);
      const pending = data.runs.find((r) => isPendingReview(r.status));
      if (pending && !selectedId) {
        setSelectedId(pending.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workplace insights');
    } finally {
      setLoading(false);
    }
  }, [getToken, selectedId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => runs.find((r) => r.id === selectedId) ?? runs.find((r) => isPendingReview(r.status)) ?? null,
    [runs, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setDrafts([]);
      return;
    }
    const proposals = selected.coaching_patterns?.proposals ?? [];
    setDrafts(
      proposals.map((p) => ({
        module_title: p.module_title || '',
        target_skill_gap: p.target_skill_gap || '',
        outline_points: [...(p.outline_points || [])],
        evidence_event_ids: [...(p.evidence_event_ids || [])],
      })),
    );
  }, [selected?.id]);

  const threadId = selected?.langgraph_thread_id || selected?.ingestion_job_id || '';

  const handleResume = async (decision: 'approved' | 'rejected' | 'modify') => {
    const token = await getToken();
    if (!token || !threadId) return;
    setActing(true);
    setError(null);
    try {
      await resumeWorkplaceIntelligenceRun(
        threadId,
        {
          admin_decision: decision,
          modified_curriculum_drafts:
            decision === 'modify' || decision === 'approved' ? drafts : undefined,
        },
        { token },
      );
      await load();
      setSelectedId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActing(false);
    }
  };

  const pendingCount = runs.filter((r) => isPendingReview(r.status)).length;

  return (
    <section
      className={cn(HATCH_COMMAND_DEEP_TILE_CLASS, 'mt-8 p-6 sm:p-8')}
      aria-labelledby="workplace-insights-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Phase 2 · Workplace intelligence
          </p>
          <h2 id="workplace-insights-heading" className="mt-1 text-xl font-semibold text-foreground">
            Workplace insights & coaching drafts
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            After Slack, Gmail, or Teams sync, the AI brain analyzes redacted messages and proposes
            training modules. Review and approve before they go live.
          </p>
        </div>
        {pendingCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            {pendingCount} awaiting review
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-8 flex justify-center py-10 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : runs.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          No intelligence runs yet. Connect workplace apps under Settings → Integrations and run a
          sync to trigger analysis.
        </p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,280px)_1fr]">
          <ul className="space-y-2 border-r-0 lg:border-r lg:border-border lg:pr-4">
            {runs.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(run.id)}
                  className={cn(
                    'w-full rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                    selected?.id === run.id
                      ? 'border-primary/40 bg-primary/10'
                      : 'border-border/60 hover:bg-muted/40',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium capitalize">{run.status.replace(/_/g, ' ')}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatWhen(run.created_at)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {(run.coaching_patterns?.proposals?.length ?? 0)} proposal(s)
                  </p>
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <div className="min-w-0 space-y-4">
              <div className="text-xs text-muted-foreground">
                Window: {formatWhen(selected.time_window_start)} →{' '}
                {formatWhen(selected.time_window_end)}
              </div>

              {isPendingReview(selected.status) ? (
                <>
                  <p className="text-sm font-medium text-foreground">Proposed coaching modules</p>
                  {selected.coaching_patterns?.refusal_message ? (
                    <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {selected.coaching_patterns.refusal_message}
                    </div>
                  ) : null}
                  <div className="space-y-4">
                    {drafts.map((draft, idx) => (
                      <div
                        key={`${draft.module_title}-${idx}`}
                        className="rounded-lg border border-border/70 bg-muted/20 p-4"
                      >
                        <label className="text-[11px] font-semibold uppercase text-muted-foreground">
                          Module title
                        </label>
                        <input
                          className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                          value={draft.module_title}
                          onChange={(e) => {
                            const next = [...drafts];
                            next[idx] = { ...next[idx], module_title: e.target.value };
                            setDrafts(next);
                          }}
                        />
                        <label className="mt-3 block text-[11px] font-semibold uppercase text-muted-foreground">
                          Skill gap
                        </label>
                        <input
                          className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                          value={draft.target_skill_gap || ''}
                          onChange={(e) => {
                            const next = [...drafts];
                            next[idx] = { ...next[idx], target_skill_gap: e.target.value };
                            setDrafts(next);
                          }}
                        />
                        <label className="mt-3 block text-[11px] font-semibold uppercase text-muted-foreground">
                          Outline (one per line)
                        </label>
                        <textarea
                          className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                          rows={3}
                          value={(draft.outline_points || []).join('\n')}
                          onChange={(e) => {
                            const next = [...drafts];
                            next[idx] = {
                              ...next[idx],
                              outline_points: e.target.value
                                .split('\n')
                                .map((l) => l.trim())
                                .filter(Boolean),
                            };
                            setDrafts(next);
                          }}
                        />

                        {(draft.evidence_event_ids?.length ?? 0) > 0 ? (
                          <div className="mt-3 text-xs text-muted-foreground">
                            Evidence (verified):{' '}
                            <span className="font-medium text-foreground">
                              {draft.evidence_event_ids!.length}
                            </span>
                            <div className="mt-1 text-[11px]">
                              IDs:{' '}
                              {draft.evidence_event_ids!.slice(0, 5).join(', ')}
                              {draft.evidence_event_ids!.length > 5 ? '…' : ''}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      className="rounded-xl"
                      disabled={acting || !threadId || drafts.length === 0}
                      onClick={() => void handleResume('approved')}
                    >
                      {acting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="mr-2 h-4 w-4" />
                      )}
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="rounded-xl"
                      disabled={acting || !threadId || drafts.length === 0}
                      onClick={() => void handleResume('modify')}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      Save edits & approve
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      disabled={acting || !threadId || drafts.length === 0}
                      onClick={() => void handleResume('rejected')}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    This run is <span className="font-medium text-foreground">{selected.status}</span>.
                    {selected.status === 'completed'
                      ? ' Approved insights are saved to Company DNA and draft Hatch modules when a draft course exists.'
                      : null}
                  </p>
                  {selected.coaching_patterns?.refusal_message ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">
                      {selected.coaching_patterns.refusal_message}
                    </div>
                  ) : null}
                  {selected.coaching_patterns?.proposals?.length ? (
                    <ul className="list-disc space-y-1 pl-5 text-foreground">
                      {selected.coaching_patterns.proposals.map((p, i) => (
                        <li key={i}>
                          <span>{p.module_title}</span>
                          {(p.evidence_event_ids?.length ?? 0) > 0 ? (
                            <span className="text-xs text-muted-foreground">
                              {' '}
                              (evidence: {p.evidence_event_ids?.length})
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
