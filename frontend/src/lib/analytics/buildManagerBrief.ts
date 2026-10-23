import type {
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';

export type TrafficTone = 'green' | 'yellow' | 'red' | 'neutral';

export type BriefPerson = {
  userId: string;
  name: string;
  why: string;
};

export type QueuePriority = 'talk' | 'unblock' | 'practice';

export type MorningQueueRow = {
  userId: string;
  name: string;
  why: string;
  action: string;
  due: string;
  severity: number;
  priority: QueuePriority;
};

export type SkillBarDetail = {
  moduleTitle: string;
  avgScore: number;
  sampleCount: number;
  weakestReps: { name: string; score: number }[];
  kind?: 'objection' | 'module' | 'hub';
};

export type SkillBar = {
  name: string;
  score: number;
  details: SkillBarDetail[];
};

export type RampRow = {
  userId: string;
  name: string;
  day: number;
  stage: 'Watch' | 'Know' | 'Practice' | 'Certified' | 'Live';
  onPlan: boolean;
};

export type SnapshotStat = {
  id: string;
  label: string;
  value: string;
  tone: TrafficTone;
  hint: string;
  people: BriefPerson[];
  /**
   * One entry per person behind `value`, largest first. Drives the card's
   * distribution chart, so every bar is a measured quantity — empty when
   * there is nothing to plot. `value` sets bar height; `display` is the
   * readable quantity shown on hover, since the unit differs per stat.
   */
  series: { label: string; value: number; display: string }[];
  /** Says what a bar height means, since the unit differs per stat. */
  seriesCaption: string;
};

export type TrafficTile = {
  id: 'ready' | 'at_risk' | 'live_score' | 'ramp' | 'coaching';
  label: string;
  value: string;
  tone: TrafficTone;
  hint: string;
  actionHint: string;
  people: BriefPerson[];
};

export type ManagerBrief = {
  headline: string;
  tiles: TrafficTile[];
  snapshot: SnapshotStat[];
  morningQueue: MorningQueueRow[];
  skillLeak: {
    sentence: string;
    strongest: SkillBar;
    weakest: SkillBar;
    /** Present only when 3+ distinct scored skill categories exist. */
    ok: SkillBar | null;
  } | null;
  ramp: RampRow[];
  lackingCourses: {
    moduleTitle: string;
    behindCount: number;
    people: BriefPerson[];
  }[];
  repTrends: RepTrendRow[];
  rampDistribution: RampBucket[];
};

export type RepTrendPoint = {
  date: string;
  avgScore: number | null;
  sessions: number;
};

export type RepTrendRow = {
  userId: string;
  name: string;
  points: RepTrendPoint[];
  wowScoreDelta: number | null;
  wowSessionsDelta: number | null;
};

export type RampBucket = {
  label: string;
  count: number;
};

function repName(r: HatchRepProgressRow): string {
  return r.full_name?.trim() || r.email?.split('@')[0]?.trim() || 'Rep';
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function isGraduated(r: HatchRepProgressRow): boolean {
  return (r.enrollment_status || '').toLowerCase() === 'graduated' || Boolean(r.graduated_at);
}

function isIdle(r: HatchRepProgressRow, days: number): boolean {
  const d = daysSince(r.last_active_at);
  if (d == null) return true;
  return d >= days;
}

function stuckCellsFor(userId: string, heatmap: HatchTeamHeatmapCell[]): HatchTeamHeatmapCell[] {
  return heatmap.filter((h) => {
    if (h.user_id !== userId) return false;
    const s = (h.status || '').toLowerCase();
    const health = (h.workspace_health_status || '').toLowerCase();
    return s === 'failed' || s === 'in_progress' || health === 'behind' || health === 'at_risk';
  });
}

export function stageFor(
  r: HatchRepProgressRow,
  heatmap: HatchTeamHeatmapCell[],
): RampRow['stage'] {
  if (isGraduated(r)) {
    return isIdle(r, 7) ? 'Certified' : 'Live';
  }
  const cells = heatmap.filter((h) => h.user_id === r.user_id);
  const anyVoice =
    cells.some((c) => c.end_of_module_voice_enabled) || (r.voice_practice_pending ?? 0) > 0;
  const anyQuiz = cells.some((c) => (c.format || '') === 'quiz' || (c.format || '') === 'milestone');
  const started = cells.some((c) => {
    const s = (c.status || '').toLowerCase();
    return s === 'in_progress' || s === 'passed' || s === 'failed';
  });
  if (anyVoice || cells.some((c) => (c.format || '') === 'live_sim')) return 'Practice';
  if (anyQuiz || (r.progress_percent ?? 0) >= 25) return 'Know';
  if (started || (r.progress_percent ?? 0) > 0) return 'Watch';
  return 'Watch';
}

function pushQueue(
  queue: MorningQueueRow[],
  atRisk: BriefPerson[],
  row: MorningQueueRow,
  markRisk: boolean,
) {
  queue.push(row);
  if (markRisk) {
    atRisk.push({ userId: row.userId, name: row.name, why: row.why });
  }
}

export function buildManagerBrief(
  repsInput: HatchRepProgressRow[],
  heatmap: HatchTeamHeatmapCell[],
  opts?: {
    periodDays?: number;
    periodCaption?: string;
    windowedCallAvg?: number | null;
    windowedCallByRep?: { userId: string; name: string; avgScore: number }[];
  },
): ManagerBrief {
  // Upstream queries have been observed returning more than one row for the
  // same rep (e.g. a join fan-out). Every list below is built directly from
  // `reps` without its own dedup, so a duplicate row here silently becomes
  // a duplicate person in every tile, the New hires panel, etc. — and two
  // entries with the same userId + why collide on React key, which is what
  // breaks the drilldown panel's render. Dedupe once, at the entry point,
  // instead of patching each downstream list separately.
  const reps = [...new Map(repsInput.map((r) => [r.user_id, r])).values()];
  const periodDays = Math.max(1, opts?.periodDays ?? 7);
  const periodCaption = opts?.periodCaption ?? (periodDays === 7 ? 'Last 7 days' : `Last ${periodDays} days`);

  const enrolled = reps.length;
  const certified = reps.filter(isGraduated);
  const assigned = enrolled;

  const atRisk: BriefPerson[] = [];
  const queue: MorningQueueRow[] = [];

  for (const r of reps) {
    const name = repName(r);
    const idleDays = daysSince(r.last_active_at);
    const stuck = stuckCellsFor(r.user_id, heatmap);
    const score = r.avg_score ?? 0;
    const enrolledDays = daysSince(r.enrolled_at) ?? 0;
    const voicePending = r.voice_practice_pending ?? 0;

    if (!isGraduated(r) && stuck.length > 0) {
      const cell = stuck[0]!;
      const quiet = idleDays != null && idleDays > 0 ? ` · quiet ${idleDays}d` : '';
      pushQueue(
        queue,
        atRisk,
        {
          userId: r.user_id,
          name,
          why: `Stuck on ${cell.module_title}${quiet}`,
          action: `Unblock ${cell.module_title}`,
          due: 'Today',
          severity: 80 + stuck.length,
          priority: 'unblock',
        },
        true,
      );
    } else if (isGraduated(r) && isIdle(r, periodDays)) {
      pushQueue(
        queue,
        atRisk,
        {
          userId: r.user_id,
          name,
          why: `Certified, no practice in ${idleDays ?? periodDays} days`,
          action: 'Assign 2 objection drills',
          due: 'Today',
          severity: 70,
          priority: 'practice',
        },
        true,
      );
    } else if (!isGraduated(r) && enrolledDays >= 10 && (r.completed_modules ?? 0) === 0) {
      pushQueue(
        queue,
        atRisk,
        {
          userId: r.user_id,
          name,
          why: `New hire · day ${enrolledDays} · no first mock`,
          action: 'Get first scored mock done',
          due: 'Today',
          severity: 90,
          priority: 'talk',
        },
        true,
      );
    } else if (score > 0 && score < 55) {
      pushQueue(
        queue,
        atRisk,
        {
          userId: r.user_id,
          name,
          why: `Call score ${Math.round(score)}, too low to go live`,
          action: 'Ride along on next close',
          due: 'Today',
          severity: 85,
          priority: 'talk',
        },
        true,
      );
    } else if (voicePending > 0 && isIdle(r, 5)) {
      pushQueue(
        queue,
        atRisk,
        {
          userId: r.user_id,
          name,
          why: `${voicePending} assigned drill${voicePending === 1 ? '' : 's'} still open`,
          action: 'Follow up on assigned practice',
          due: 'Today',
          severity: 60,
          priority: 'practice',
        },
        true,
      );
    }
  }

  const uniqueRisk = [...new Map(atRisk.map((p) => [p.userId, p])).values()];
  const morningQueue = [...new Map(queue.map((q) => [q.userId, q])).values()]
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 8);

  const scored = reps.map((r) => r.avg_score ?? 0).filter((s) => s > 0);
  const windowedAvg = opts?.windowedCallAvg;
  const liveScore =
    windowedAvg != null
      ? Math.round(windowedAvg)
      : scored.length
        ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length)
        : 0;
  const liveHint = windowedAvg != null ? periodCaption : 'All time';
  const livePeople: BriefPerson[] =
    opts?.windowedCallByRep != null
      ? opts.windowedCallByRep
          .filter((r) => r.avgScore < 70)
          .map((r) => ({
            userId: r.userId,
            name: r.name,
            why: `Score ${Math.round(r.avgScore)}`,
          }))
      : reps
          .filter((r) => (r.avg_score ?? 0) > 0 && (r.avg_score ?? 0) < 70)
          .map((r) => ({
            userId: r.user_id,
            name: repName(r),
            why: `Score ${Math.round(r.avg_score ?? 0)}`,
          }));
  const liveTone: TrafficTone =
    liveScore === 0 ? 'neutral' : liveScore >= 70 ? 'green' : liveScore >= 55 ? 'yellow' : 'red';

  const newHires = reps.filter((r) => !isGraduated(r) && (daysSince(r.enrolled_at) ?? 0) <= 45);
  const rampRows: RampRow[] = newHires.map((r) => {
    const day = daysSince(r.enrolled_at) ?? 0;
    const stage = stageFor(r, heatmap);
    const expected = Math.min(100, (day / 30) * 100);
    const onPlan =
      stage === 'Certified' ||
      stage === 'Live' ||
      (r.progress_percent ?? 0) >= expected - 15 ||
      (day <= 7 && (r.progress_percent ?? 0) >= 0);
    return { userId: r.user_id, name: repName(r), day, stage, onPlan: day <= 4 ? true : onPlan };
  });
  const onPlanCount = rampRows.filter((r) => r.onPlan).length;
  const rampPct = rampRows.length ? Math.round((onPlanCount / rampRows.length) * 100) : 100;
  const rampTone: TrafficTone =
    rampRows.length === 0 ? 'neutral' : rampPct >= 80 ? 'green' : rampPct >= 60 ? 'yellow' : 'red';

  const coachingOpen = reps.filter(
    (r) => (r.voice_practice_pending ?? 0) > 0 || stuckCellsFor(r.user_id, heatmap).length > 0,
  );
  const coachingDone = coachingOpen.filter((r) => !isIdle(r, periodDays)).length;
  const coachingIgnored = coachingOpen.filter((r) => isIdle(r, periodDays));
  const coachingTone: TrafficTone =
    coachingOpen.length === 0 ? 'green' : coachingIgnored.length === 0 ? 'yellow' : 'red';

  const readyValue = assigned === 0 ? '0' : `${certified.length} / ${assigned}`;
  const readyTone: TrafficTone =
    assigned === 0 ? 'neutral' : certified.length > 0 ? 'green' : 'yellow';

  const riskTone: TrafficTone =
    uniqueRisk.length === 0 ? 'green' : uniqueRisk.length <= 2 ? 'yellow' : 'red';

  const practicedWeek = reps.filter((r) => !isIdle(r, periodDays));
  const certifiedIdle = certified.filter((r) => isIdle(r, periodDays));
  const openDrillPeople = reps.filter((r) => (r.voice_practice_pending ?? 0) > 0);
  const openDrillCount = openDrillPeople.reduce((n, r) => n + (r.voice_practice_pending ?? 0), 0);

  const failAttempts = new Map<string, { name: string; title: string; attempts: number }>();
  for (const h of heatmap) {
    const failed = (h.status || '').toLowerCase() === 'failed';
    const attempts = h.voice_practice_attempts ?? 0;
    if (!failed && attempts < 3) continue;
    const key = `${h.user_id}:${h.module_id}`;
    const prev = failAttempts.get(key);
    const nextAttempts = Math.max(attempts, failed ? 1 : 0, prev?.attempts ?? 0);
    failAttempts.set(key, {
      name: h.rep_name || 'Rep',
      title: h.module_title,
      attempts: nextAttempts,
    });
  }
  const repeatMisses = [...failAttempts.entries()]
    .filter(([, row]) => row.attempts >= 3)
    .sort((a, b) => b[1].attempts - a[1].attempts);
  const repeatMissPeople: BriefPerson[] = repeatMisses.map(([key, row]) => ({
    userId: key.split(':')[0]!,
    name: row.name,
    why: `${row.title} · ${row.attempts} attempts`,
  }));

  const byFormat = new Map<
    string,
    {
      scores: number[];
      byModule: Map<string, { scores: number[]; people: Map<string, { name: string; score: number }> }>;
    }
  >();
  for (const h of heatmap) {
    if (h.score == null || !Number.isFinite(h.score)) continue;
    const key =
      h.format === 'live_sim'
        ? 'Objections'
        : h.format === 'quiz'
          ? 'Product knowledge'
          : h.format === 'milestone'
            ? 'Closing'
            : 'Discovery';
    const bucket =
      byFormat.get(key) ?? {
        scores: [] as number[],
        byModule: new Map<string, { scores: number[]; people: Map<string, { name: string; score: number }> }>(),
      };
    bucket.scores.push(h.score);
    const title = (h.module_title || 'Untitled').trim() || 'Untitled';
    const mod =
      bucket.byModule.get(title) ?? {
        scores: [] as number[],
        people: new Map<string, { name: string; score: number }>(),
      };
    mod.scores.push(h.score);
    const prev = mod.people.get(h.user_id);
    if (!prev || h.score < prev.score) {
      mod.people.set(h.user_id, { name: h.rep_name || 'Rep', score: h.score });
    }
    bucket.byModule.set(title, mod);
    byFormat.set(key, bucket);
  }
  const skillBars: SkillBar[] = [...byFormat.entries()]
    .map(([name, bucket]) => ({
      name,
      score: Math.round(bucket.scores.reduce((a, b) => a + b, 0) / bucket.scores.length),
      details: [...bucket.byModule.entries()]
        .map(([moduleTitle, mod]) => ({
          moduleTitle,
          avgScore: Math.round(mod.scores.reduce((a, b) => a + b, 0) / mod.scores.length),
          sampleCount: mod.scores.length,
          weakestReps: [...mod.people.values()]
            .sort((a, b) => a.score - b.score)
            .slice(0, 4),
          kind: 'module' as const,
        }))
        .sort((a, b) => a.avgScore - b.avgScore),
    }))
    .sort((a, b) => b.score - a.score);

  let skillLeak: ManagerBrief['skillLeak'] = null;
  if (skillBars.length >= 1) {
    const strongest = skillBars[0]!;
    const weakest = skillBars[skillBars.length - 1]!;
    // Only fill typical when 3+ distinct scored categories exist — otherwise
    // the middle index collides with strongest (e.g. duplicate "Closing").
    const ok = skillBars.length >= 3 ? skillBars[Math.floor((skillBars.length - 1) / 2)]! : null;
    let sentence: string;
    if (skillBars.length === 1) {
      sentence = `Only scored skill so far is ${strongest.name} at ${strongest.score}.`;
    } else if (weakest.score < 70) {
      sentence = `Fix ${weakest.name} first (${weakest.score}). ${strongest.name} is fine (${strongest.score}).`;
    } else if (periodDays <= 7 && periodCaption.includes('7')) {
      sentence = `No leak this week. Weakest is ${weakest.name} at ${weakest.score}.`;
    } else {
      sentence = `No leak in ${periodCaption.toLowerCase()}. Weakest is ${weakest.name} at ${weakest.score}.`;
    }
    skillLeak = {
      sentence,
      strongest,
      ok,
      weakest,
    };
  }

  const behindByModule = new Map<string, { moduleTitle: string; people: Map<string, string> }>();
  for (const h of heatmap) {
    const s = (h.status || '').toLowerCase();
    const health = (h.workspace_health_status || '').toLowerCase();
    if (!(s === 'failed' || s === 'not_started' || health === 'behind')) continue;
    const row = behindByModule.get(h.module_id) ?? {
      moduleTitle: h.module_title,
      people: new Map<string, string>(),
    };
    row.people.set(h.user_id, h.rep_name || 'Rep');
    behindByModule.set(h.module_id, row);
  }
  const lackingCourses = [...behindByModule.values()]
    .map((m) => ({
      moduleTitle: m.moduleTitle,
      behindCount: m.people.size,
      people: [...m.people.entries()].slice(0, 6).map(([userId, name]) => ({
        userId,
        name,
        why: m.moduleTitle,
      })),
    }))
    .sort((a, b) => b.behindCount - a.behindCount)
    .slice(0, 6);

  const firstNeed = morningQueue[0];
  const headline =
    uniqueRisk.length === 0
      ? 'Nobody needs you this morning. The team is healthy.'
      : firstNeed
        ? `${uniqueRisk.length} ${uniqueRisk.length === 1 ? 'person needs' : 'people need'} you today. Start with ${firstNeed.name}.`
        : `${uniqueRisk.length} ${uniqueRisk.length === 1 ? 'person needs' : 'people need'} you today.`;

  const snapshot: SnapshotStat[] = [
    {
      id: 'practiced',
      label: periodDays === 7 ? 'Practiced this week' : 'Practiced in range',
      value: `${practicedWeek.length}`,
      tone: practicedWeek.length >= Math.max(1, Math.ceil(enrolled * 0.6)) ? 'green' : 'yellow',
      hint: periodDays === 7 ? 'Anyone active in the last 7 days' : 'Active in selected period',
      people: practicedWeek.map((r) => ({
        userId: r.user_id,
        name: repName(r),
        why: r.last_active_at ? `Last ${new Date(r.last_active_at).toLocaleDateString()}` : 'Active',
      })),
      series: practicedWeek
        .map((r) => {
          const days = Math.min(periodDays, daysSince(r.last_active_at) ?? periodDays - 1);
          return {
            label: repName(r),
            value: Math.max(1, periodDays - days),
            display: days <= 0 ? 'active today' : `active ${days}d ago`,
          };
        })
        .sort((a, b) => b.value - a.value),
      seriesCaption: 'One bar per rep. Taller means practiced more recently',
    },
    {
      id: 'idle_certified',
      label: 'Certified, idle',
      value: String(certifiedIdle.length),
      tone: certifiedIdle.length === 0 ? 'green' : certifiedIdle.length <= 2 ? 'yellow' : 'red',
      hint: 'Ready to sell, but not practicing',
      people: certifiedIdle.map((r) => ({
        userId: r.user_id,
        name: repName(r),
        why: `Quiet ${daysSince(r.last_active_at) ?? periodDays}+ days`,
      })),
      series: certifiedIdle
        .map((r) => {
          const days = daysSince(r.last_active_at) ?? periodDays;
          return { label: repName(r), value: days, display: `${days}d quiet` };
        })
        .sort((a, b) => b.value - a.value),
      seriesCaption: 'One bar per rep. Taller means quiet for longer',
    },
    {
      id: 'drills',
      label: 'Open drills',
      value: String(openDrillCount),
      tone: openDrillCount === 0 ? 'green' : openDrillCount <= 3 ? 'yellow' : 'red',
      hint: 'Assigned practice still waiting',
      people: openDrillPeople.map((r) => ({
        userId: r.user_id,
        name: repName(r),
        why: `${r.voice_practice_pending} open`,
      })),
      series: openDrillPeople
        .map((r) => {
          const open = r.voice_practice_pending ?? 0;
          return { label: repName(r), value: open, display: `${open} open` };
        })
        .sort((a, b) => b.value - a.value),
      seriesCaption: 'One bar per rep. Taller means more drills waiting',
    },
    {
      id: 'repeat',
      label: 'Same miss, 3+ times',
      value: String(repeatMissPeople.length),
      tone: repeatMissPeople.length === 0 ? 'green' : 'red',
      hint: 'Practicing the wrong thing',
      people: repeatMissPeople,
      series: repeatMisses.map(([, row]) => ({
        label: row.name,
        value: row.attempts,
        display: `${row.attempts} attempts · ${row.title}`,
      })),
      seriesCaption: 'One bar per stuck module. Taller means more failed attempts',
    },
  ];

  return {
    headline,
    tiles: [
      {
        id: 'ready',
        label: 'Can go live',
        value: readyValue,
        tone: readyTone,
        hint: 'Certified / assigned',
        actionHint: 'Who can take live accounts',
        people: certified.map((r) => ({
          userId: r.user_id,
          name: repName(r),
          why: 'Certified',
        })),
      },
      {
        id: 'at_risk',
        label: 'Need you today',
        value: String(uniqueRisk.length),
        tone: riskTone,
        hint: 'Risk, not average',
        actionHint: 'Talk to these people first',
        people: uniqueRisk,
      },
      {
        id: 'live_score',
        label: 'Call score',
        value: liveScore > 0 ? String(liveScore) : '0',
        tone: liveTone,
        hint: liveHint,
        actionHint: 'Training % lies. Calls do not.',
        people: livePeople,
      },
      {
        id: 'ramp',
        label: 'New hires on plan',
        value: rampRows.length ? `${rampPct}%` : '0%',
        tone: rampTone,
        hint: rampRows.length ? `${onPlanCount} of ${rampRows.length}` : 'No new hires',
        actionHint: 'Pipeline of future producers',
        people: rampRows
          .filter((r) => !r.onPlan)
          .map((r) => ({
            userId: r.userId,
            name: r.name,
            why: `Day ${r.day} · ${r.stage}`,
          })),
      },
      {
        id: 'coaching',
        label: 'Did the work?',
        value: coachingOpen.length === 0 ? 'Clear' : `${coachingDone}/${coachingOpen.length}`,
        tone: coachingTone,
        hint: 'Assigned vs ignored',
        actionHint: 'Coaching from last week',
        people: coachingIgnored.map((r) => ({
          userId: r.user_id,
          name: repName(r),
          why: `Ignored ${periodDays}+ days`,
        })),
      },
    ],
    snapshot,
    morningQueue,
    skillLeak,
    ramp: rampRows.sort((a, b) => Number(a.onPlan) - Number(b.onPlan) || b.day - a.day),
    lackingCourses,
    repTrends: [],
    rampDistribution: rampDistributionFromReps(reps),
  };
}

function rampDays(r: HatchRepProgressRow): number | null {
  if (!r.enrolled_at) return null;
  const start = new Date(r.enrolled_at).getTime();
  if (!Number.isFinite(start)) return null;
  const endIso = r.graduated_at || r.last_active_at;
  if (!endIso) return null;
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

function rampDistributionFromReps(reps: HatchRepProgressRow[]): RampBucket[] {
  const buckets: { label: string; lo: number; hi: number | null; count: number }[] = [
    { label: '0 to 7d', lo: 0, hi: 7, count: 0 },
    { label: '8 to 14d', lo: 8, hi: 14, count: 0 },
    { label: '15 to 30d', lo: 15, hi: 30, count: 0 },
    { label: '31 to 45d', lo: 31, hi: 45, count: 0 },
    { label: '46d+', lo: 46, hi: null, count: 0 },
  ];
  for (const r of reps) {
    if (!isGraduated(r)) continue;
    const days = rampDays(r);
    if (days == null) continue;
    for (const b of buckets) {
      if (b.hi == null ? days >= b.lo : days >= b.lo && days <= b.hi) {
        b.count += 1;
        break;
      }
    }
  }
  return buckets.map(({ label, count }) => ({ label, count }));
}