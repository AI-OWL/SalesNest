'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Gauge,
  Headphones,
  Loader2,
  Quote,
  UserPlus,
  Users,
} from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { LibraryScenarioAssignPicker } from '@/components/library/LibraryScenarioAssignPicker';
import { CourseCardHero } from '@/components/library/CourseCardHero';
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { cn } from '@/lib/utils';
import {
  deleteAdminTrainingScenario,
  fetchAdminTrainingScenario,
  fetchAdminTrainingScenarioPracticeStatus,
  fetchAnalyticsSearchableMembers,
  patchAdminTrainingScenarioAssignees,
} from '@/features/hatch-admin/api';
import { ADMIN_TRAINING_SCENARIOS_QUERY_KEY } from '@/components/library/LibraryTrainingScenariosSection';

const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
);

const BTN_SECONDARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]';
const BTN_PRIMARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-[color:var(--color-primary-text)] outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)] disabled:opacity-50';

function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">
        {icon}
      </span>
      {label}
    </span>
  );
}

function initials(name: string | null, email: string | null) {
  const src = (name || email || '?').trim();
  return src
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="px-6 py-5 sm:px-7">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
        {label}
      </p>
      <div className="text-[14px] leading-relaxed text-[color:var(--t1)]">{children}</div>
    </section>
  );
}

export default function LibraryScenarioDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const scenarioId = typeof params?.scenarioId === 'string' ? params.scenarioId : '';
  const [editingAssignees, setEditingAssignees] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: [...ADMIN_TRAINING_SCENARIOS_QUERY_KEY, scenarioId],
    enabled: Boolean(scenarioId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenario(scenarioId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load scenario');
      return res.data.scenario;
    },
  });

  const membersQuery = useQuery({
    queryKey: ['admin-analytics-members'],
    queryFn: async () => {
      const res = await fetchAnalyticsSearchableMembers();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load teammates');
      return res.data.members;
    },
    enabled: editingAssignees,
  });

  const practiceQuery = useQuery({
    queryKey: ['admin-scenario-practice', scenarioId],
    enabled: editingAssignees && Boolean(scenarioId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioPracticeStatus(scenarioId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load practice status');
      return res.data;
    },
  });

  const practiceByUserId = useMemo(() => {
    const out: Record<string, { completed: boolean; best_score: number | null }> = {};
    for (const row of practiceQuery.data?.members ?? []) {
      out[row.user_id] = { completed: row.completed, best_score: row.best_score };
    }
    return out;
  }, [practiceQuery.data]);

  const reassignMutation = useMutation({
    mutationFn: async (assigneeIds: string[]) => {
      const res = await patchAdminTrainingScenarioAssignees(scenarioId, assigneeIds);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not update assignees');
      return res.data.scenario;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
      setEditingAssignees(false);
    },
    onError: (err: Error) => setError(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      const res = await deleteAdminTrainingScenario(scenarioId);
      if (res.error) throw new Error(res.error);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
      router.push('/training');
    },
    onError: (err: Error) => setError(err.message),
  });

  const row = detailQuery.data;

  if (!scenarioId) return null;

  if (detailQuery.isPending) {
    return (
      <div className="w-full min-w-0 bg-[color:var(--bg)]">
        <div className={cn(PAGE_SCROLL, 'flex min-h-[50vh] items-center justify-center')}>
          <RouteMorphLoading label="Loading scenario" variant="embedded" />
        </div>
      </div>
    );
  }

  if (!row) {
    return (
      <div className="w-full min-w-0 bg-[color:var(--bg)]">
        <div className={PAGE_SCROLL}>
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href="/training"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Training Hub
            </Link>
            <h1 className="mt-5 text-[30px] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
              Scenario not found
            </h1>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">This scenario may have been removed.</p>
          </div>
        </div>
      </div>
    );
  }

  const difficulty = (row.difficulty || 'medium').replace(/_/g, ' ');
  const objections = row.objection_patterns ?? [];
  const assignedLabel =
    row.assignees.length === 1 ? '1 assigned' : `${row.assignees.length} assigned`;

  return (
    <div className="w-full min-w-0 bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className={PAGE_SCROLL}>
        <header className="shrink-0">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href="/training"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Training Hub
            </Link>

            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  Training Hub
                </p>
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {row.title}
                </h1>
                {row.description?.trim() ? (
                  <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                    {row.description.trim()}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip icon={<Headphones className="size-3.5" />} label={row.persona_name} />
                  <StatChip icon={<Gauge className="size-3.5" />} label={difficulty} />
                  <StatChip icon={<Users className="size-3.5" />} label={assignedLabel} />
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => {
                    setError(null);
                    setEditingAssignees(true);
                  }}
                >
                  <UserPlus className="size-4" aria-hidden />
                  Assign
                </button>
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  disabled={removeMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Remove “${row.title}”?`)) removeMutation.mutate();
                  }}
                >
                  {removeMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : null}
                  Remove
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className={cn('mx-auto w-full px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          {error ? (
            <div className="mb-5 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--rt)] px-4 py-3 text-[13px] text-[color:var(--r)]">
              {error}
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="overflow-hidden rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)]">
              <div className="h-[160px] border-b border-[color:var(--line2)]">
                <CourseCardHero icon={Headphones} prominent unifiedSurface />
              </div>

              {row.opening_line?.trim() ? (
                <div className="border-b border-[color:var(--line2)] bg-[color:var(--bt)] px-6 py-5 sm:px-7">
                  <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                    <Quote className="size-3.5" aria-hidden />
                    Opening line
                  </p>
                  <p className="text-[16px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                    “{row.opening_line.trim()}”
                  </p>
                </div>
              ) : null}

              <div className="divide-y divide-[color:var(--line2)]">
                {row.situation_brief?.trim() ? (
                  <Section label="Situation">
                    <p className="whitespace-pre-wrap">{row.situation_brief.trim()}</p>
                  </Section>
                ) : null}
                {row.background?.trim() ? (
                  <Section label="Buyer background">
                    <p className="whitespace-pre-wrap">{row.background.trim()}</p>
                  </Section>
                ) : null}
                {objections.length > 0 ? (
                  <Section label="Objections">
                    <ul className="space-y-2">
                      {objections.map((item) => (
                        <li
                          key={item}
                          className="rounded-[var(--r-lg)] bg-[color:var(--s2)] px-3.5 py-2.5 text-[13px] leading-relaxed"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </Section>
                ) : null}
                {row.user_notes?.trim() ? (
                  <Section label="Notes">
                    <p className="whitespace-pre-wrap">{row.user_notes.trim()}</p>
                  </Section>
                ) : null}
                {row.practice_prompt?.trim() ? (
                  <Section label="Practice prompt">
                    <p className="whitespace-pre-wrap text-[color:var(--t2)]">{row.practice_prompt.trim()}</p>
                  </Section>
                ) : null}
              </div>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
              <section className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Buyer
                </p>
                <p className="mt-2 text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {row.persona_name}
                </p>
                <dl className="mt-4 space-y-2.5">
                  {[
                    row.persona_disc_type ? ['DISC', row.persona_disc_type] : null,
                    row.persona_industry ? ['Industry', row.persona_industry] : null,
                    row.persona_tone ? ['Tone', row.persona_tone] : null,
                    row.persona_gender ? ['Voice', row.persona_gender] : null,
                  ]
                    .filter((pair): pair is [string, string] => Boolean(pair))
                    .map(([k, v]) => (
                      <div key={k} className="flex items-baseline justify-between gap-3 text-[13px]">
                        <dt className="text-[color:var(--t3)]">{k}</dt>
                        <dd className="text-right font-medium capitalize text-[color:var(--t1)]">{v}</dd>
                      </div>
                    ))}
                </dl>
              </section>

              <section className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                    Assigned
                  </p>
                  <span className="text-[12px] tabular-nums text-[color:var(--t3)]">
                    {row.assignees.length}
                  </span>
                </div>

                {editingAssignees ? (
                  <LibraryScenarioAssignPicker
                    members={membersQuery.data ?? []}
                    membersLoading={membersQuery.isPending || practiceQuery.isPending}
                    initialIds={row.assignees.map((a) => a.user_id)}
                    submitting={reassignMutation.isPending}
                    submitLabel="Save assignees"
                    onCancel={() => setEditingAssignees(false)}
                    onSubmit={(ids) => reassignMutation.mutate(ids)}
                    practiceByUserId={practiceQuery.isSuccess ? practiceByUserId : undefined}
                  />
                ) : row.assignees.length === 0 ? (
                  <p className="text-[13px] text-[color:var(--t2)]">Nobody assigned yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {row.assignees.map((a) => (
                      <li key={a.user_id} className="flex items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[11px] font-semibold text-[color:var(--blue)]">
                          {initials(a.full_name, a.email)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-[color:var(--t1)]">
                            {a.full_name || 'Teammate'}
                          </span>
                          {a.email ? (
                            <span className="block truncate text-[12px] text-[color:var(--t3)]">{a.email}</span>
                          ) : null}
                        </span>
                        {a.completed ? (
                          <span className="shrink-0 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--g)]">
                            {typeof a.best_score === 'number'
                              ? `Done · ${Math.round(a.best_score)}`
                              : 'Done'}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] text-[color:var(--t3)]">Not started</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
