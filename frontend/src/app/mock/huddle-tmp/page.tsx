'use client';
/* eslint-disable */
import { useEffect, useState } from 'react';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AppShell } from '@/components/layout/AppShell';
import { WorkspaceDashboard } from '@/components/workspace/WorkspaceDashboard';
import { useAuthStore } from '@/store/authStore';

const reps = Array.from({ length: 8 }, (_, i) => ({ user_id: 'r' + i, name: 'Rep ' + i, status: 'ready' }));
const ids = reps.map((r) => r.user_id);
const labels: any = { payment: 'Payment & Monthly Budget Objections', trade_in: 'Trade-In Appraisal Pushback', product: 'Model & Trim Knowledge', appointment: 'Appointment Setting / Phone Control', discovery: 'Discovery & Needs Assessment' };
const sk = (v: (number | null)[]) => Object.keys(labels).map((key, i) => ({ key, label: labels[key], score: v[i], samples: v[i] == null ? 0 : 6 }));
const full: any = {
  window_days: 30, weekly_practice_goal: 5,
  floor_ready: { ready: 6, total: 8, pct: 75, gained_this_week: 2, reps },
  objection: { score: 78, previous: 72, delta: 6, target: 80, roleplay_score: 80, roleplay_count: 20, real_call_score: 74, real_call_count: 10, categories: [] },
  attention: [{ user_id: 'r1', name: 'Ben Carter', overdue: 1, practice_sessions: 2, missed_goal: true, uncertified_walkarounds: 0 }],
  call_alerts: { flags: 3, analyzed_calls: 14, items: [] },
  skill_focus: { window_days: 14, target: 80, skills: sk([48, 55, 61, 74, 82]) },
  drill: { title: 'Payment & Budget Pushback', scenario_title: '5-Min Drill: Payment & Budget Pushback', score: 48, prompt: 'This is a drill prompt', objections: ['x'], assignee_ids: ids },
  spotlight: { course_id: 'c1', title: '2026 Honda Accord', completed: 4, total: 8, assignee_ids: ids.slice(4) },
};
const empty: any = {
  ...full, floor_ready: { ready: 0, total: 2, pct: 0, gained_this_week: 0, reps: reps.slice(0, 2) },
  objection: { ...full.objection, score: null, delta: null }, attention: [], call_alerts: { flags: 0, analyzed_calls: 0, items: [] },
  skill_focus: { window_days: 14, target: 80, skills: sk([null, null, null, null, null]) },
  drill: { ...full.drill, title: 'Common Buyer Objections', score: null, assignee_ids: ids.slice(0, 2) }, spotlight: null,
};

export default function P() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const tok = `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify({ exp: 9999999999 }))}.sig`;
    const w = window as any;
    w.calls = [];
    const mode = new URLSearchParams(location.search).get('m');
    const orig = window.fetch;
    window.fetch = async (input: any, init?: any) => {
      const u = String(input?.url ?? input);
      if (!u.includes('/api/')) return orig(input, init);
      const j = (b: any, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
      if (init?.method === 'POST') {
        const b = JSON.parse(init.body); w.calls.push({ u, b });
        await new Promise((r) => setTimeout(r, 600));
        if (u.includes('training-scenarios')) {
          if (u && mode === 'empty') return j({ detail: 'Scenario service unavailable' }, 400);
          full.drill.assignee_ids = [];
          return j({ scenario: { assignees: b.assignee_ids.map((user_id: string) => ({ user_id })) } });
        }
        if (u.includes('/enroll')) {
          full.spotlight.assignee_ids = [];
          return j({ results: b.profile_ids.map((profile_id: string) => ({ profile_id, outcome: 'enrolled' })) });
        }
      }
      if (u.includes('overview-kpis')) {
        if (mode === 'err') return j({ detail: 'x' }, 500);
        if (mode === 'load') return new Promise(() => {});
        return j(u.includes('team_id') || mode === 'empty' ? empty : full);
      }
      if (u.endsWith('/api/teams')) return j([{ id: 't1', name: 'Floor sales', member_count: 2 }]);
      if (u.includes('/api/teams/t1')) return j({ id: 't1', members: [] });
      if (u.includes('work-board')) return j({ items: [] });
      return j({ detail: 'nope' }, 404);
    };
    const t = setTimeout(() => {
      const user = { id: 'u1', email: 'a@b.co', user_metadata: { full_name: 'Alex Doe' } };
      useAuthStore.setState({ user, session: { access_token: tok, user }, role: 'admin', profile: { id: 'u1', role: 'admin', full_name: 'Alex Doe', organization_name: 'Summit Auto Group' }, initialized: true, loading: false, getToken: async () => tok, awaitInitialized: async () => {} } as any);
      setOk(true);
    }, 1500);
    return () => clearTimeout(t);
  }, []);
  if (!ok) return null;
  return (
    <PathnameContext.Provider value="/workspace">
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <WorkspaceDashboard dashboard={{ organization_name: 'Summit Auto Group', team_stats: { total_enrolled: 2 } } as any} cc={{} as any} teamAnalytics={{} as any} dateRange={{} as any} onDateRangeChange={() => {}} rangeDays={7} displayFirstName="Alex" />
        </div>
      </AppShell>
    </PathnameContext.Provider>
  );
}
