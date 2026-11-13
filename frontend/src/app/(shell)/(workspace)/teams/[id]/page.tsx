'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveTeam,
  completeAssignment,
  createAssignment,
  fetchTeam,
  fetchTeamPerformance,
  removeMember,
  type AdminTeamDetail,
  type AssignmentType,
  type RepTeamDetail,
} from '@/features/teams/api';
import { dashDate, dashNum } from '@/features/teams/format';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useAuthStore } from '@/store/authStore';
import { isStaffRole } from '@/lib/auth/roles';

function isAdminDetail(t: AdminTeamDetail | RepTeamDetail): t is AdminTeamDetail {
  return 'version' in t && 'organization_id' in t;
}

export default function TeamDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');
  const role = useAuthStore((s) => s.profile?.role);
  const staff = isStaffRole(role);
  const qc = useQueryClient();
  const [tab, setTab] = useState<'overview' | 'performance' | 'assignments'>('overview');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignType, setAssignType] = useState<AssignmentType>('custom_task');
  const [message, setMessage] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ['teams', id],
    queryFn: async () => {
      const res = await fetchTeam(id);
      if (res.error) throw new Error(res.error || 'Failed');
      return res.data!;
    },
    enabled: Boolean(id),
  });

  const perfQuery = useQuery({
    queryKey: ['teams', id, 'performance'],
    queryFn: async () => {
      const res = await fetchTeamPerformance(id);
      if (res.error) throw new Error(res.error || 'Failed');
      return res.data!;
    },
    enabled: Boolean(id) && staff && tab === 'performance',
  });

  const team = teamQuery.data;
  const inactiveRep =
    team && !isAdminDetail(team) && team.membership_active === false
      ? team.friendly_message || "You're no longer a member of this team"
      : null;

  const archiveMut = useMutation({
    mutationFn: () => archiveTeam(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teams', id] });
      setMessage('Team archived. Members were notified once.');
    },
  });

  const removeMut = useMutation({
    mutationFn: (userId: string) => removeMember(id, userId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['teams', id] }),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      createAssignment(id, { assignment_type: assignType, title: assignTitle.trim() }),
    onSuccess: () => {
      setAssignTitle('');
      void qc.invalidateQueries({ queryKey: ['teams', id] });
    },
  });

  const completeMut = useMutation({
    mutationFn: (assignmentId: string) => completeAssignment(id, assignmentId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['teams', id] }),
  });

  const members = useMemo(() => team?.members || [], [team]);
  const assignments = useMemo(() => team?.assignments || [], [team]);

  if (teamQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <div className="h-8 w-56 animate-pulse rounded bg-[color:var(--s3)]" />
        <div className="h-40 animate-pulse rounded-xl bg-[color:var(--s3)]" />
      </div>
    );
  }

  if (teamQuery.error || !team) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <p className="text-[color:var(--t1)]">Couldn’t load this team.</p>
        <button type="button" className="mt-2 text-[color:var(--blue)]" onClick={() => void teamQuery.refetch()}>
          Retry
        </button>
      </div>
    );
  }

  if (inactiveRep) {
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <h1 className="text-xl font-semibold text-[color:var(--t1)]">{team.name}</h1>
        <p className="mt-3 text-[color:var(--t2)]">{inactiveRep}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[color:var(--t1)]">{team.name}</h1>
          {team.description ? (
            <p className="mt-1 text-sm text-[color:var(--t2)]">{team.description}</p>
          ) : null}
        </div>
        {staff && isAdminDetail(team) && !team.archived_at ? (
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Archiving stops new reminders. Members are notified once. Continue?',
                )
              ) {
                archiveMut.mutate();
              }
            }}
            className="rounded-xl border border-[color:var(--line)] px-3 py-2 text-sm text-[color:var(--t2)]"
          >
            Archive team
          </button>
        ) : null}
      </div>

      {message ? (
        <p className="mt-3 text-sm text-[color:var(--t2)]" role="status">
          {message}
        </p>
      ) : null}

      {staff ? (
        <div className="mt-6 flex gap-2" role="tablist">
          {(
            [
              ['overview', 'Members'],
              ['performance', 'Performance'],
              ['assignments', 'Assignments'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                tab === k ? 'bg-[color:var(--blue)] text-white' : 'bg-[color:var(--s3)] text-[color:var(--t2)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {(!staff || tab === 'overview') && (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-[color:var(--t2)]">Members</h2>
          <ul className="mt-3 divide-y divide-[color:var(--line)] rounded-xl border border-[color:var(--line)]">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="font-medium text-[color:var(--t1)]">{m.full_name || '—'}</div>
                  <div className="text-xs text-[color:var(--t3)]">
                    {m.role} · Joined {dashDate(m.account_joined_at)}
                    {m.hatch_enrolled_at ? ` · Hatch ${dashDate(m.hatch_enrolled_at)}` : ''}
                  </div>
                </div>
                {staff ? (
                  <button
                    type="button"
                    className="text-sm text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                    onClick={() => {
                      if (
                        window.confirm(
                          `We’ll notify ${m.full_name || 'this rep'}. They’ll lose access to this team’s assignments.`,
                        )
                      ) {
                        removeMut.mutate(m.user_id);
                      }
                    }}
                  >
                    Remove
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {staff && tab === 'performance' ? (
        <section className="mt-6 space-y-6">
          {perfQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-[color:var(--s3)]" />
              ))}
            </div>
          ) : null}
          {perfQuery.data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  { label: 'Members', value: perfQuery.data.member_count, decimals: 0 },
                  { label: 'Avg score', value: perfQuery.data.team_avg_score, decimals: 1, suffix: '%' },
                  {
                    label: 'Assignment completion',
                    value: perfQuery.data.assignment_completion_pct,
                    decimals: 1,
                    suffix: '%',
                  },
                  { label: 'Overdue', value: perfQuery.data.overdue_count, decimals: 0 },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4"
                  >
                    <div className="text-xs text-[color:var(--t3)]">{kpi.label}</div>
                    <div className="mt-2 text-2xl font-semibold text-[color:var(--t1)]">
                      <AnimatedNumber
                        value={kpi.value}
                        decimals={kpi.decimals}
                        suffix={kpi.suffix}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[color:var(--line)]">
                <table className="min-w-full text-sm">
                  <thead className="bg-[color:var(--s3)] text-[color:var(--t2)]">
                    <tr>
                      <th className="p-3 text-left">Rep</th>
                      <th className="p-3 text-left">Score</th>
                      <th className="p-3 text-left">Practice hrs</th>
                      <th className="p-3 text-left">Last practice</th>
                      <th className="p-3 text-left">Assignments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perfQuery.data.members.map((m) => (
                      <tr key={m.user_id} className="border-t border-[color:var(--line)]">
                        <td className="p-3">{m.full_name || '—'}</td>
                        <td className="p-3">{dashNum(m.overall_pct, 1)}</td>
                        <td className="p-3">{dashNum(m.practice_hours, 1)}</td>
                        <td className="p-3">{dashDate(m.last_practice_at)}</td>
                        <td className="p-3">{dashNum(m.assignment_completion_pct, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <h3 className="text-sm font-medium text-[color:var(--t2)]">Skills</h3>
                {!perfQuery.data.skills_available ? (
                  <p className="mt-2 text-sm text-[color:var(--t3)]">
                    Skill scores not available yet
                  </p>
                ) : (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {perfQuery.data.skills.map((s) => (
                      <li
                        key={s.skill_id}
                        className="rounded-xl border border-[color:var(--line)] px-3 py-2 text-sm"
                      >
                        <span className="text-[color:var(--t1)]">{s.skill_name}</span>
                        <span className="float-right tabular-nums text-[color:var(--t2)]">
                          {dashNum(s.avg_score, 1)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {perfQuery.data.weak_skills.length ? (
                  <p className="mt-3 text-sm text-[color:var(--t2)]">
                    Weak skills: {perfQuery.data.weak_skills.join(', ')}
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {(!staff || tab === 'assignments') && (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-[color:var(--t2)]">Assignments</h2>
          <ul className="mt-3 space-y-2">
            {assignments.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3"
              >
                <div>
                  <div className="font-medium text-[color:var(--t1)]">{a.title}</div>
                  <div className="text-xs text-[color:var(--t3)]">
                    {a.assignment_type}
                    {a.due_at ? ` · Due ${dashDate(a.due_at)}` : ''}
                    {staff && a.completion_pct != null ? ` · ${dashNum(a.completion_pct, 1)}% done` : ''}
                    {!staff && a.my_completed != null
                      ? a.my_completed
                        ? ' · Completed'
                        : ' · Incomplete'
                      : ''}
                  </div>
                </div>
                {!staff && a.assignment_type === 'custom_task' && !a.my_completed ? (
                  <button
                    type="button"
                    className="rounded-xl bg-[color:var(--blue)] px-3 py-1.5 text-sm text-white"
                    onClick={() => completeMut.mutate(a.id)}
                  >
                    Mark complete
                  </button>
                ) : null}
              </li>
            ))}
            {assignments.length === 0 ? (
              <li className="text-sm text-[color:var(--t3)]">No assignments yet.</li>
            ) : null}
          </ul>

          {staff ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <input
                value={assignTitle}
                onChange={(e) => setAssignTitle(e.target.value)}
                placeholder="New assignment title"
                className="min-w-[200px] flex-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2 text-sm"
              />
              <select
                value={assignType}
                onChange={(e) => setAssignType(e.target.value as AssignmentType)}
                className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2 text-sm"
              >
                <option value="custom_task">Custom task</option>
                <option value="module">Module</option>
                <option value="scenario">Scenario</option>
                <option value="course">Course</option>
              </select>
              <button
                type="button"
                disabled={!assignTitle.trim() || assignMut.isPending}
                onClick={() => assignMut.mutate()}
                className="rounded-xl bg-[color:var(--blue)] px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Assign
              </button>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
