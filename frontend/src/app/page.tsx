'use client';

import { useEffect } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Flame, Trophy, Clock } from 'lucide-react';

import { useGamificationStore } from '@/store/gamificationStore';
import { useAuthStore } from '@/store/authStore';

/* ================= FAKE DATA (UI ONLY) ================= */

const FAKE_RECENT_SESSIONS = [
  { 
    id: '1', 
    name: 'John Doe', 
    company: 'Acme Corporation',
    duration: '12m 34s',
    date: 'Today',
    score: 85 
  },
  { 
    id: '2', 
    name: 'Sarah Johnson', 
    company: 'Acme Corporation',
    duration: '15m 3s',
    date: 'Yesterday',
    score: 65 
  },
  { 
    id: '3', 
    name: 'Mike Chen', 
    company: 'Acme Corporation',
    duration: '10m 45s',
    date: '2d ago',
    score: 75 
  },
  { 
    id: '4', 
    name: 'David Park', 
    company: 'Acme Corporation',
    duration: '5m 45s',
    date: '3d ago',
    score: 95 
  },
];

const FAKE_ACHIEVEMENTS = [
  { text: 'Completed training session', time: '2h ago' },
  { text: 'Moved up 3 ranks', time: '5h ago' },
  { text: 'Score increased by 20', time: '1d ago' },
  { text: 'New streak unlocked', time: '2d ago' },
];

const FAKE_WEEKLY_GOALS = [
  { label: 'Complete 5 sessions', percent: 87 },
  { label: 'Maintain 80% score', percent: 87 },
  { label: 'Advanced difficulty', percent: 87 },
  { label: 'Perfect voice clarity', percent: 87 },
];

/* ================= PAGE ================= */

export default function Home() {
  const { user } = useAuthStore();
  const { summary, initialized, initialize } = useGamificationStore();

  useEffect(() => {
    if (user && !initialized) {
      initialize();
    }
  }, [user, initialized, initialize]);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'there';

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-neutral-50 p-5 pb-8 space-y-4 flex-shrink-0">

          {/* ================= HEADER + STATS ================= */}
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-neutral-900">Dashboard</h1>

            <div className="flex gap-3">
              <StatCard
                label="Total Practice Sessions"
                value={summary ? String(summary.total_sessions) : '0'}
              />

              <StatCard
                label="Avg Score"
                value={summary ? `${Math.round(summary.average_score)}/100` : '0/100'}
              />

              <StatCard
                label="Rank"
                value={summary?.rank ? `#${summary.rank}` : '#0'}
              />

              <StatCard
                icon={<Flame className="w-3.5 h-3.5 text-rose-500" />}
                label="Win Streak"
                value={summary ? `${summary.streak_current} days` : '0 days'}
              />
            </div>
          </div>

          {/* ================= WELCOME CARD ================= */}
          <Card className="bg-gradient-to-r from-rose-50 to-pink-50 border-rose-100">
            <CardContent className="flex items-center justify-between p-6">
              <div>
                <h2 className="text-xl font-bold text-neutral-900">
                  Welcome back, {displayName}!
                </h2>
                <p className="text-sm text-neutral-600 mt-1.5">
                  Track your progress and continue mastering your sales skills with AI-powered training.
                </p>
              </div>

              <Button 
                className="bg-neutral-900 hover:bg-neutral-800 text-white px-6 py-5 text-base font-medium"
              >
                Start Training
              </Button>
            </CardContent>
          </Card>

          {/* ================= RECENT SESSIONS ================= */}
          <Card className="border-neutral-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between pb-3 px-6 pt-5">
              <CardTitle className="text-lg font-bold text-rose-600">Recent Sessions</CardTitle>
              <Button 
                variant="outline" 
                size="sm"
                className="border-neutral-300 text-neutral-700 hover:bg-neutral-50 h-8 text-xs"
              >
                View All
              </Button>
            </CardHeader>

            <CardContent className="px-6 pb-4">
              <div className="divide-y divide-neutral-100">
                {FAKE_RECENT_SESSIONS.map((s) => (
                  <SessionRow
                    key={s.id}
                    name={s.name}
                    company={s.company}
                    duration={s.duration}
                    date={s.date}
                    score={s.score}
                  />
                ))}
              </div>
            </CardContent>
          </Card>

          {/* ================= BOTTOM GRID ================= */}
          <div className="grid grid-cols-2 gap-5">

            {/* Achievements */}
            <Card className="border-neutral-200 bg-white">
              <CardHeader className="pb-3 px-6 pt-5">
                <CardTitle className="text-lg font-bold text-rose-600">Recent Achievements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-6 pb-4">
                {FAKE_ACHIEVEMENTS.map((item, idx) => (
                  <AchievementRow key={idx} text={item.text} time={item.time} />
                ))}
              </CardContent>
            </Card>

            {/* Weekly Goals */}
            <Card className="border-neutral-200 bg-white">
              <CardHeader className="pb-3 px-6 pt-5">
                <CardTitle className="text-lg font-bold text-rose-600">Weekly Goals</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-6 pb-4">
                {FAKE_WEEKLY_GOALS.map((g, idx) => (
                  <GoalRow key={idx} label={g.label} percent={g.percent} />
                ))}
              </CardContent>
            </Card>

          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

/* ================= HELPER COMPONENTS ================= */

function StatCard({
  label,
  value,
  icon,
}: {
  label?: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 py-2 min-w-[130px]">
      <div className="flex items-center gap-2 mb-0.5">
        {icon}
        {label && <p className="text-neutral-500 text-[10px] font-medium">{label}</p>}
      </div>
      <p className="font-bold text-base text-neutral-900">{value}</p>
    </div>
  );
}

function SessionRow({
  name,
  company,
  duration,
  date,
  score,
}: {
  name: string;
  company: string;
  duration: string;
  date: string;
  score: number;
}) {
  return (
    <div className="flex items-center justify-between py-3.5 first:pt-0 last:pb-0 hover:bg-neutral-50 transition-colors -mx-6 px-6">
      <div>
        <p className="font-semibold text-sm text-neutral-900 mb-0.5">Training Session Title</p>
        <div className="flex items-center gap-2.5 text-[11px] text-neutral-500">
          <span>{name} - {company}</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {duration}
          </span>
          <span>{date}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right">
          <p className="font-bold text-lg text-neutral-900">{score}%</p>
          <p className="text-[10px] text-neutral-500">Score</p>
        </div>
        <Button 
          size="sm" 
          variant="outline"
          className="border-neutral-300 text-neutral-700 hover:bg-neutral-50 h-7 text-xs px-3"
        >
          View
        </Button>
      </div>
    </div>
  );
}

function AchievementRow({ text, time }: { text: string; time: string }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-6 h-6 rounded-full bg-neutral-900 flex items-center justify-center flex-shrink-0">
          <Trophy className="w-3 h-3 text-white" />
        </div>
        <span className="text-xs font-medium text-neutral-900">{text}</span>
      </div>
      <span className="text-[10px] text-neutral-500">{time}</span>
    </div>
  );
}

function GoalRow({
  label,
  percent,
}: {
  label: string;
  percent: number;
}) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="font-medium text-neutral-900">{label}</span>
        <span className="font-semibold text-neutral-900">{percent}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-neutral-200 overflow-hidden">
        <div
          className="h-1.5 rounded-full bg-gradient-to-r from-rose-500 to-rose-600"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}