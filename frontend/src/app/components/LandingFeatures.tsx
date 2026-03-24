'use client';

import { motion } from 'framer-motion';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

/* ── Mini UI mockups (static, decorative) ─────────────────────────── */

function ChatMockup() {
  return (
    <div className="mt-5 space-y-3">
      {/* Buyer message */}
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-muted-foreground">B</span>
        </div>
        <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[75%]">
          <p className="text-sm text-foreground">We already have a solution in place. Why would we switch?</p>
        </div>
      </div>
      {/* User message */}
      <div className="flex items-start gap-2.5 justify-end">
        <div className="bg-primary/10 rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[75%]">
          <p className="text-sm text-foreground">Totally fair — most of our customers said the same thing before they saw a 30% lift in close rates.</p>
        </div>
        <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-primary-foreground">Y</span>
        </div>
      </div>
    </div>
  );
}

function ScoreMockup() {
  const metrics = [
    { label: 'Tonality', value: 92 },
    { label: 'Pacing', value: 78 },
    { label: 'Objections', value: 85 },
    { label: 'Talk / listen', value: 68 },
  ];

  return (
    <div className="mt-5 flex flex-col items-center gap-5">
      {/* Score ring */}
      <div className="relative w-24 h-24">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="42" fill="none" stroke="hsl(var(--muted))" strokeWidth="8" />
          <circle
            cx="50" cy="50" r="42"
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${87 * 2.639} ${100 * 2.639}`}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-bold text-foreground">87</span>
        </div>
      </div>
      {/* Metric bars */}
      <div className="w-full space-y-2.5">
        {metrics.map((m) => (
          <div key={m.label} className="flex items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground w-20 shrink-0">{m.label}</span>
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{ width: `${m.value}%` }}
              />
            </div>
            <span className="text-xs font-bold text-foreground w-6 text-right">{m.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StreakMockup() {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const active = [true, true, true, true, true, false, false];

  return (
    <div className="mt-5 space-y-4">
      {/* Week streak circles */}
      <div className="flex items-center justify-between">
        {days.map((d, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                active[i]
                  ? 'bg-mastery text-white'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {d}
            </div>
          </div>
        ))}
      </div>
      {/* XP badge */}
      <div className="flex items-center gap-2">
        <div className="px-2.5 py-1 rounded-full bg-xp/15 text-xp text-xs font-bold">
          2,450 XP
        </div>
        <span className="text-xs text-muted-foreground">this week</span>
      </div>
      {/* Mini leaderboard row */}
      <div className="flex items-center gap-3 bg-muted/50 rounded-xl px-3 py-2">
        <span className="text-sm font-bold text-mastery">#1</span>
        <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
          <span className="text-[10px] font-bold text-primary">JG</span>
        </div>
        <span className="text-sm font-medium text-foreground flex-1">You</span>
        <span className="text-xs font-bold text-xp">2,450</span>
      </div>
    </div>
  );
}

function PlacementMockup() {
  const levels = [
    { label: 'Beginner', fill: 100, color: 'bg-muted-foreground/40' },
    { label: 'Intermediate', fill: 100, color: 'bg-accent' },
    { label: 'Advanced', fill: 35, color: 'bg-primary' },
  ];

  return (
    <div className="mt-5 space-y-3">
      {levels.map((l) => (
        <div key={l.label} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{l.label}</span>
            {l.fill < 100 && (
              <span className="text-[10px] font-bold text-primary px-1.5 py-0.5 rounded bg-primary/10">
                Placed here
              </span>
            )}
          </div>
          <div className="h-2.5 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${l.color}`}
              style={{ width: `${l.fill}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Features Section ─────────────────────────────────────────────── */

export function LandingFeatures() {
  return (
    <section id="features" className="relative py-28 sm:py-32 px-6">
      <div className="pointer-events-none absolute inset-0 bg-muted/20" aria-hidden />
      <div className="relative max-w-5xl mx-auto">
        {/* Header */}
        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <p className="text-sm font-semibold text-primary tracking-wide uppercase">
            Products
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-foreground tracking-tight">
            Train the way you sell—voice, personas, and real leads
          </h2>
          <p className="text-muted-foreground mt-3 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            Dynamic buyer personas (industry, DISC, objections), live voice via the Realtime API,
            CRM-backed prep, and post-session scoring your managers can act on.
          </p>
        </motion.div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* AI Roleplay — large */}
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="md:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-soft md:p-8"
          >
            <h3 className="text-lg font-bold text-foreground">AI roleplay</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mt-1">
              Talk to buyers that push back like real prospects—grounded in your vertical,
              DISC style, and objection patterns. Pull in CRM leads when you want practice
              to match live opportunities.
            </p>
            <ChatMockup />
          </motion.div>

          {/* Real-Time Scoring */}
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="md:col-span-1 rounded-2xl border border-border bg-card p-6 shadow-soft"
          >
            <h3 className="text-lg font-bold text-foreground">AI scoring</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mt-1">
              After each session, see structured feedback: tonality, pacing, objection handling,
              and talk/listen ratio—not just a single vague score.
            </p>
            <ScoreMockup />
          </motion.div>

          {/* Compete & Climb */}
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="md:col-span-1 rounded-2xl border border-border bg-card p-6 shadow-soft"
          >
            <h3 className="text-lg font-bold text-foreground">Compete & Climb</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mt-1">
              XP, streaks, and leaderboards. Your team gets better when everyone&apos;s trying to be #1.
            </p>
            <StreakMockup />
          </motion.div>

          {/* Hatch Onboarding — wide */}
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="md:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-soft md:p-8"
          >
            <h3 className="text-lg font-bold text-foreground">Hatch onboarding</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mt-1">
              Placement and learning paths help new reps start at the right difficulty and ramp
              with scenarios that mirror your playbook—not generic scripts.
            </p>
            <PlacementMockup />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
