'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight, CheckCircle2, Mic, Brain, BarChart3,
  Users, Zap, Shield, Mail, Phone, Building2,
  MessageSquare, Send, ChevronRight, Trophy, Flame,
  TrendingUp, Target, Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

/* ─── typed easing ─── */
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];
const rise   = (d = 0) => ({ initial: { opacity: 0, y: 40 },  whileInView: { opacity: 1, y: 0 },  viewport: { once: true, margin: '-60px' }, transition: { duration: 0.75, ease: EASE, delay: d } });
const slideL = (d = 0) => ({ initial: { opacity: 0, x: -50 }, whileInView: { opacity: 1, x: 0 },  viewport: { once: true, margin: '-60px' }, transition: { duration: 0.85, ease: EASE, delay: d } });
const slideR = (d = 0) => ({ initial: { opacity: 0, x: 50 },  whileInView: { opacity: 1, x: 0 },  viewport: { once: true, margin: '-60px' }, transition: { duration: 0.85, ease: EASE, delay: d } });

/* ─── thin accent rule ─── */
const R = () => <div className="w-10 h-px bg-primary my-5" />;

/* ─── mock window chrome ─── */
function Chrome({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3 bg-muted/40 border-b border-border">
      <span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
      <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/60" />
      <span className="h-2.5 w-2.5 rounded-full bg-green-500/60" />
      <span className="ml-3 text-[11px] text-muted-foreground/50 tracking-wide">{label}</span>
    </div>
  );
}

/* ─── data ─── */
const painPoints = [
  {
    quote: '"I thought I handled that objection well."',
    truth: 'You said "I understand" and kept talking. The prospect went silent. You lost the deal.',
  },
  {
    quote: '"My reps know the pitch. They just need more leads."',
    truth: 'They know the words. They freeze on objections. More leads just means more losses, faster.',
  },
  {
    quote: '"We do role-plays in our weekly team meeting."',
    truth: '20 minutes, once a week, with a colleague who goes easy on you. That\'s not practice. That\'s theater.',
  },
];

const howItWorks = [
  { step: '01', icon: Brain,     title: 'Pick your scenario',     desc: 'Cold call, objection handling, discovery, enterprise close. 30-day fast track or daily challenge. You choose the pressure.' },
  { step: '02', icon: Mic,       title: 'Talk to a real AI buyer', desc: 'Not a chatbot. A live voice call with a persona that interrupts, pushes back, stalls, and goes off-script — exactly like your worst prospect.' },
  { step: '03', icon: BarChart3, title: 'Get scored instantly',    desc: 'Tonality. Pacing. Objection handling. Talk/listen ratio. Scored and explained in seconds — not a week later in your 1:1.' },
  { step: '04', icon: TrendingUp,'title': 'Improve every session', desc: 'Skill gaps surface automatically. Your manager sees exactly where to coach. You show up to the real call ready.' },
];

const features = [
  { icon: Mic,       title: 'Live AI Voice Calls',     desc: 'Powered by OpenAI Realtime API. Not text. Not a script. A real two-way voice conversation that fights back.' },
  { icon: Brain,     title: 'DISC Buyer Personas',     desc: 'Analytical. Driver. Expressive. Amiable. Every persona type you\'ll face — built on personality science.' },
  { icon: BarChart3, title: 'Instant AI Scoring',      desc: '4-axis breakdown after every call. Tonality, pacing, objection handling, talk ratio. Know exactly what to fix.' },
  { icon: Users,     title: 'Train on Real Leads',     desc: 'Import from HubSpot, Salesforce, or Follow Up Boss. Practice on your actual pipeline, not fake names.' },
  { icon: Trophy,    title: 'Leaderboards & XP',       desc: 'Streaks, badges, weekly rankings. Because the best reps are competitive — even in practice.' },
  { icon: Shield,    title: 'Enterprise Security',     desc: 'SSO, row-level security, encrypted CRM credentials. Your data stays yours.' },
];

const scoreBars = [
  { label: 'Tonality & Confidence', pct: 88, cls: 'bg-emerald-500' },
  { label: 'Pacing & Energy',       pct: 74, cls: 'bg-primary' },
  { label: 'Objection Handling',    pct: 68, cls: 'bg-yellow-500' },
  { label: 'Talk / Listen',         pct: 42, cls: 'bg-destructive' },
];

const leaderRows = [
  { rank: 1, name: 'You',       score: '63%', xp: '6,319', streak: '7d', delta: '+2',  isYou: true  },
  { rank: 2, name: 'James G.',  score: '41%', xp: '2,509', streak: '3d', delta: '—',   isYou: false },
  { rank: 3, name: 'Prince R.', score: '19%', xp: '1,936', streak: '1d', delta: '—',   isYou: false },
  { rank: 4, name: 'Sofia L.',  score: '55%', xp: '1,204', streak: '5d', delta: '+1',  isYou: false },
];

const objections = [
  { obj: '"We already do role-plays."',          answer: 'Once a week, with a colleague who knows your pitch and goes easy on you. That\'s not deliberate practice. SalesNest gives you 24/7 reps against AI that doesn\'t pull punches.' },
  { obj: '"My reps are too busy to practice."',  answer: 'A session takes 8 minutes. It happens before the call, not instead of work. Reps who practice 3× a week ramp 32% faster. Busy is expensive.' },
  { obj: '"We\'ll just use ChatGPT for this."',  answer: 'ChatGPT won\'t interrupt you. It won\'t go silent. It won\'t say "send me something in writing." SalesNest uses Realtime voice API — it\'s a real call, not a chat.' },
];

const pricingPlans = [
  {
    name: 'Starter', price: '$0', period: 'forever',
    detail: 'For individuals who want to get good.',
    points: ['Unlimited voice practice sessions', 'Basic AI score breakdown', 'Core persona library', 'Daily challenges'],
    cta: 'Start Free — No Card', featured: false,
  },
  {
    name: 'Team', price: '$49', period: '/user / mo',
    detail: 'For managers tired of losing winnable deals.',
    points: ['Everything in Starter', 'Manager coaching dashboard', 'Team leaderboards & XP', 'CRM integrations', 'AI scouting reports per lead', 'Skill-gap heatmaps'],
    cta: 'Talk to Sales', featured: true,
  },
  {
    name: 'Enterprise', price: 'Custom', period: '',
    detail: 'For orgs where pipeline is a board-level conversation.',
    points: ['Everything in Team', 'SSO & access control', 'Custom CRM integrations', 'Dedicated CSM & onboarding', 'SLA-backed uptime', 'Compliance & audit logging'],
    cta: 'Contact Us', featured: false,
  },
];

const companySizes = ['1–10', '11–50', '51–200', '201–500', '500+'];
const roles = ['Sales Leader', 'VP of Sales', 'Revenue Operations', 'Enablement', 'Founder / CEO', 'Other'];

/* ═══════════════════════════════════════════════════════════════
   COMPONENT
═══════════════════════════════════════════════════════════════ */
export function LandingInfoSections() {
  const [openObj, setOpenObj] = useState<number | null>(null);
  const [form, setForm] = useState({ name: '', email: '', company: '', size: '', role: '', message: '' });
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending]     = useState(false);

  function onChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    setForm(s => ({ ...s, [e.target.name]: e.target.value }));
  }
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    await new Promise(r => setTimeout(r, 1200));
    setSending(false);
    setSubmitted(true);
  }

  return (
    /* Inherits bg-background from the page wrapper — no inline bg here */
    <div className="overflow-hidden">

      {/* ──────────────────────────────────────────
          THE PAIN  ·  id="about"
      ────────────────────────────────────────── */}
      <section id="about" className="pt-32 pb-24 px-6 scroll-mt-20">
        <div className="max-w-6xl mx-auto">
          <motion.div {...rise(0)} className="text-center mb-20">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Sound familiar?
            </span>
            <h2 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-foreground">
              The conversations your reps
              <br />
              <span className="text-muted-foreground/50">aren&apos;t prepared for.</span>
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {painPoints.map(({ quote, truth }, i) => (
              <motion.div key={i} {...rise(i * 0.1)}
                className="rounded-2xl border border-border bg-card p-7 flex flex-col gap-5">
                <p className="text-base font-semibold text-foreground leading-snug">{quote}</p>
                <div className="w-8 h-px bg-primary/60" />
                <p className="text-sm text-muted-foreground leading-relaxed">{truth}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          BIG STATEMENT
      ────────────────────────────────────────── */}
      <section className="py-20 px-6">
        <motion.div {...rise(0)} className="max-w-5xl mx-auto text-center">
          <p className="text-3xl sm:text-5xl font-semibold leading-tight text-foreground">
            <span className="text-muted-foreground/40">The difference between your top rep
            and everyone else</span>
            {' '}<span className="text-foreground">isn&apos;t talent.</span>
            {' '}<span className="text-muted-foreground/40">It&apos;s reps.</span>
          </p>
          <p className="mt-8 text-lg text-muted-foreground font-light max-w-2xl mx-auto">
            Top performers practice more. They fail in private so they win in front of buyers.
            SalesNest gives every rep on your team the same unfair advantage.
          </p>
        </motion.div>
      </section>

      {/* ──────────────────────────────────────────
          HOW IT WORKS  ·  id="how-it-works"
      ────────────────────────────────────────── */}
      <section id="how-it-works" className="py-24 px-6 scroll-mt-20">
        <div className="max-w-6xl mx-auto">
          <motion.div {...rise(0)} className="mb-20">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              How it works
            </span>
            <R />
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-foreground">
              From zero to closing
              <br />in 4 steps.
            </h2>
          </motion.div>

          <div className="space-y-0">
            {howItWorks.map(({ step, icon: Icon, title, desc }, i) => (
              <motion.div key={step} {...rise(i * 0.08)}
                className="grid grid-cols-1 lg:grid-cols-[120px_1fr] gap-6 lg:gap-12 py-10 border-b border-border last:border-b-0 group">
                <div className="flex lg:flex-col items-center lg:items-start gap-4">
                  <span className="text-5xl font-bold text-border group-hover:text-primary/30 transition-colors leading-none select-none">
                    {step}
                  </span>
                  <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                </div>
                <div className="flex flex-col justify-center">
                  <h3 className="text-xl font-semibold text-foreground">{title}</h3>
                  <p className="mt-3 text-muted-foreground leading-relaxed max-w-2xl">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          AI SCORING MOCK  ·  id="features" (first mention)
      ────────────────────────────────────────── */}
      <section id="features" className="py-24 px-6 scroll-mt-20">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">

          {/* Score card mock */}
          <motion.div {...slideL(0)}>
            <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-soft">
              <Chrome label="Practice Results · Cold Call · DISC: Driver" />
              <div className="p-8">
                {/* Ring + bars */}
                <div className="grid grid-cols-2 gap-8 items-center mb-8">
                  {/* Donut */}
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative h-32 w-32">
                      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                        <circle cx="60" cy="60" r="48" fill="none"
                          stroke="currentColor" strokeWidth="10"
                          className="text-muted/30" />
                        <motion.circle
                          cx="60" cy="60" r="48" fill="none"
                          stroke="hsl(var(--primary))" strokeWidth="10" strokeLinecap="round"
                          strokeDasharray="301"
                          initial={{ strokeDashoffset: 301 }}
                          whileInView={{ strokeDashoffset: 75 }}
                          viewport={{ once: true }}
                          transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl font-bold text-foreground">75%</span>
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wide mt-0.5">Overall</span>
                      </div>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      Good Work
                    </span>
                  </div>

                  {/* Score bars */}
                  <div className="space-y-4">
                    {scoreBars.map(({ label, pct, cls }) => (
                      <div key={label}>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-[11px] text-muted-foreground">{label}</span>
                          <span className="text-[11px] font-semibold text-foreground">{pct}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <motion.div
                            className={`h-full rounded-full ${cls}`}
                            initial={{ width: 0 }}
                            whileInView={{ width: `${pct}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 1.1, ease: EASE, delay: 0.4 }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Feedback cards */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/15 p-4">
                    <p className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wide mb-2">
                      ✓ Strength
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Led with a clear value statement. Buyer understood the benefit immediately.
                    </p>
                  </div>
                  <div className="rounded-xl bg-yellow-500/5 border border-yellow-500/15 p-4">
                    <p className="text-[10px] font-semibold text-yellow-500 uppercase tracking-wide mb-2">
                      ↑ Improve
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      You talked 74% of the time. Ask more. Let the buyer sell themselves.
                    </p>
                  </div>
                </div>

                {/* Footer */}
                <div className="mt-5 pt-5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground/50">
                  <span>Difficulty: Advanced</span>
                  <span>Persona: Direct Decision Maker</span>
                  <span className="text-primary font-semibold">+40 XP</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Copy */}
          <motion.div {...rise(0.15)}>
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              AI Scoring
            </span>
            <R />
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-foreground">
              Know exactly
              <br />what to fix.
              <br /><span className="text-muted-foreground/40">Before the real call.</span>
            </h2>
            <p className="mt-6 text-muted-foreground text-lg font-light leading-relaxed">
              Most reps finish a bad call and don&apos;t know what went wrong. SalesNest scores every
              session across 4 axes — instantly. No guessing. No waiting for a 1:1.
            </p>
            <div className="mt-10 space-y-5">
              {[
                { icon: Target,     t: 'Pinpoint your weak axis',        d: 'Talk ratio killing your deals? Tonality sending the wrong signal? The data tells you.' },
                { icon: TrendingUp, t: 'Track improvement over time',    d: 'Score trends across every session. Reps see their own progress. Managers see the team\'s.' },
                { icon: Clock,      t: '8-minute sessions, real results', d: 'You don\'t need an hour. You need 8 focused minutes before the call you care about.' },
              ].map(({ icon: Icon, t, d }) => (
                <div key={t} className="flex gap-4">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t}</p>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{d}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          FEATURES GRID  ·  (continues #features)
      ────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div {...rise(0)} className="mb-16">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Platform
            </span>
            <R />
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
              Everything in one place.
            </h2>
            <p className="mt-4 text-muted-foreground max-w-xl text-lg font-light">
              From rep practice to manager coaching to CRM intelligence — the full stack.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border rounded-2xl overflow-hidden border border-border">
            {features.map(({ icon: Icon, title, desc }, i) => (
              <motion.div key={title} {...rise(i * 0.06)}
                className="bg-background p-8 flex flex-col gap-4 group hover:bg-card transition-colors duration-300 cursor-default">
                <div className="h-11 w-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          LEADERBOARD MOCK
      ────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">

          {/* Copy */}
          <motion.div {...rise(0)}>
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Leaderboard
            </span>
            <R />
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-foreground">
              The best reps are competitive.
              <br /><span className="text-muted-foreground/40">Even in practice.</span>
            </h2>
            <p className="mt-6 text-muted-foreground text-lg font-light leading-relaxed">
              XP, streaks, badges, weekly rankings. When practice has a scoreboard, reps do it
              every day — not just when a manager asks.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {['🏆 Weekly rank', '🔥 Daily streaks', '🎖️ 12+ badges', '⚡ XP system'].map(t => (
                <span key={t} className="text-sm px-4 py-2 rounded-full border border-border text-muted-foreground">
                  {t}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Leaderboard mock */}
          <motion.div {...slideR(0.1)}>
            <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-soft">
              <Chrome label="Leaderboard · This Week" />
              <div className="p-6">
                {/* Podium */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                  {[
                    { rank: '#2', name: 'James G.',  xp: '2,509', score: '41%', highlight: false },
                    { rank: '#1', name: 'You',        xp: '6,319', score: '63%', highlight: true  },
                    { rank: '#3', name: 'Prince R.',  xp: '1,936', score: '19%', highlight: false },
                  ].map(({ rank, name, xp, score, highlight }) => (
                    <div key={rank}
                      className={`rounded-xl border p-4 text-center ${
                        highlight
                          ? 'border-primary/50 bg-primary/8'
                          : 'border-border bg-muted/20'
                      }`}
                    >
                      <p className={`text-xs font-bold mb-1 ${highlight ? 'text-primary' : 'text-muted-foreground'}`}>
                        {rank}
                      </p>
                      <p className="text-sm font-semibold text-foreground">{name}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">{xp} XP</p>
                      <p className={`text-[11px] font-semibold mt-0.5 ${highlight ? 'text-primary' : 'text-muted-foreground/50'}`}>
                        {score} avg
                      </p>
                    </div>
                  ))}
                </div>

                {/* Table */}
                <div className="space-y-1">
                  {leaderRows.map(({ rank, name, score, xp, streak, delta, isYou }) => (
                    <div key={rank}
                      className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs transition-colors ${
                        isYou
                          ? 'bg-primary/8 border border-primary/20'
                          : 'hover:bg-muted/30'
                      }`}
                    >
                      <span className={`w-5 font-bold ${isYou ? 'text-primary' : 'text-muted-foreground/50'}`}>
                        #{rank}
                      </span>
                      <span className={`flex-1 font-medium ${isYou ? 'text-foreground' : 'text-muted-foreground'}`}>
                        {name}
                      </span>
                      <span className="text-muted-foreground/50 w-10 text-right">{score}</span>
                      <span className="text-muted-foreground/50 w-14 text-right">{xp} XP</span>
                      <span className="text-primary/60 w-8 text-right">{streak}</span>
                      <span className={`w-6 text-right font-semibold ${
                        delta !== '—' ? 'text-emerald-500' : 'text-muted-foreground/25'
                      }`}>{delta}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          OBJECTIONS ACCORDION
      ────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div {...rise(0)} className="text-center mb-16">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Objections
            </span>
            <R />
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
              We&apos;ve heard them all.
            </h2>
            <p className="mt-4 text-muted-foreground text-lg font-light">
              Here are the real ones — and real answers.
            </p>
          </motion.div>

          <div className="space-y-3">
            {objections.map(({ obj, answer }, i) => (
              <motion.div key={i} {...rise(i * 0.08)}>
                <button
                  onClick={() => setOpenObj(openObj === i ? null : i)}
                  className="w-full flex items-center justify-between gap-4 rounded-2xl border border-border bg-card px-7 py-5 text-left hover:border-primary/30 transition-colors group"
                >
                  <span className="text-base font-semibold text-foreground">{obj}</span>
                  <span className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-200 ${
                    openObj === i ? 'rotate-45 border-primary/40 bg-primary/10' : 'border-border'
                  }`}>
                    <ArrowRight className={`h-3.5 w-3.5 transition-colors ${openObj === i ? 'text-primary' : 'text-muted-foreground/40'}`} />
                  </span>
                </button>
                <AnimatePresence>
                  {openObj === i && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="px-7 py-5 bg-primary/5 border border-t-0 border-border rounded-b-2xl -mt-2">
                        <p className="text-sm text-muted-foreground leading-relaxed">{answer}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          PRICING  ·  id="pricing"
      ────────────────────────────────────────── */}
      <section id="pricing" className="py-24 px-6 scroll-mt-20">
        <div className="max-w-5xl mx-auto">
          <motion.div {...rise(0)} className="text-center mb-20">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Pricing
            </span>
            <R />
            <h2 className="text-4xl sm:text-6xl font-bold tracking-tight text-foreground">
              Simple pricing.
            </h2>
            <p className="mt-4 text-muted-foreground text-lg font-light">
              Start for free. Upgrade as you grow. No hidden fees.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {pricingPlans.map((plan, i) => (
              <motion.article key={plan.name} {...rise(i * 0.1)}
                className={`relative rounded-2xl p-8 flex flex-col transition-shadow ${
                  plan.featured
                    ? 'border-2 border-primary bg-card shadow-elevated scale-[1.02] z-10'
                    : 'border border-border bg-card'
                }`}
              >
                {plan.featured && (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[11px] font-bold px-4 py-1 rounded-full tracking-wide">
                    Most Popular
                  </span>
                )}
                <div className="pb-6 border-b border-border">
                  <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-[0.18em]">
                    {plan.name}
                  </h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-5xl font-bold text-foreground">{plan.price}</span>
                    {plan.period && (
                      <span className="text-sm text-muted-foreground">{plan.period}</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{plan.detail}</p>
                </div>
                <ul className="mt-6 space-y-3 flex-1">
                  {plan.points.map(pt => (
                    <li key={pt} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      {pt}
                    </li>
                  ))}
                </ul>
                <Button className="mt-8 w-full" size="lg" variant={plan.featured ? 'default' : 'outline'}>
                  {plan.cta}
                </Button>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          CONTACT  ·  id="contact"
      ────────────────────────────────────────── */}
      <section id="contact" className="py-24 px-6 scroll-mt-20">
        <div className="max-w-6xl mx-auto">
          <motion.div {...rise(0)} className="text-center mb-20">
            <span className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary">
              Get in touch
            </span>
            <R />
            <h2 className="text-4xl sm:text-6xl font-bold tracking-tight text-foreground">
              Let&apos;s talk about your team.
            </h2>
            <p className="mt-5 text-muted-foreground max-w-lg mx-auto text-lg font-light">
              No generic demo. We walk through SalesNest with your ICP, your objections, and your actual workflow.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-10 items-start">

            {/* Sidebar */}
            <motion.div {...slideL(0)} className="lg:col-span-2 space-y-4">
              <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
                <h4 className="text-sm font-semibold text-foreground">Reach us directly</h4>
                {[
                  { icon: Mail,      label: 'Email',       value: 'hello@salesnest.ai',     href: 'mailto:hello@salesnest.ai' },
                  { icon: Phone,     label: 'Book a call', value: 'Schedule on Calendly',    href: '#contact' },
                  { icon: Building2, label: 'Enterprise',  value: 'enterprise@salesnest.ai', href: 'mailto:enterprise@salesnest.ai' },
                ].map(({ icon: Icon, label, value, href }) => (
                  <a key={label} href={href}
                    className="flex gap-3 items-center group">
                    <div className="h-9 w-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground/60">{label}</p>
                      <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{value}</p>
                    </div>
                  </a>
                ))}
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                <h4 className="text-sm font-semibold text-foreground">What to expect</h4>
                {[
                  'Demo under 30 minutes',
                  'Live in your stack within 48 hours',
                  'Dedicated CSM on Enterprise',
                  'No long-term contracts on Team',
                ].map(item => (
                  <div key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <ChevronRight className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    {item}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6">
                <MessageSquare className="h-5 w-5 text-primary mb-3" />
                <p className="text-sm text-muted-foreground leading-relaxed italic">
                  &ldquo;We ramped 12 new AEs 40% faster last quarter. The manager dashboard alone saved me 3 hours of prep every week.&rdquo;
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary">
                    JR
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Jamie R.</p>
                    <p className="text-[10px] text-muted-foreground">VP of Sales, Series B SaaS</p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Form */}
            <motion.div {...slideR(0)} className="lg:col-span-3">
              <div className="rounded-2xl border border-border bg-card p-8">
                <AnimatePresence mode="wait">
                  {submitted ? (
                    <motion.div key="ok"
                      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                      className="flex flex-col items-center text-center py-12 gap-4"
                    >
                      <div className="h-14 w-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                        <CheckCircle2 className="h-7 w-7 text-emerald-500" />
                      </div>
                      <h4 className="text-xl font-semibold text-foreground">We&apos;ll be in touch shortly</h4>
                      <p className="text-sm text-muted-foreground max-w-sm">
                        Expect a reply within one business day — usually much sooner.
                      </p>
                      <Button variant="outline"
                        onClick={() => { setSubmitted(false); setForm({ name: '', email: '', company: '', size: '', role: '', message: '' }); }}>
                        Send another message
                      </Button>
                    </motion.div>
                  ) : (
                    <motion.form key="form" onSubmit={onSubmit} className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {[
                          { id: 'name',  label: 'Full name *',  type: 'text',  req: true, ph: 'Jordan Smith' },
                          { id: 'email', label: 'Work email *', type: 'email', req: true, ph: 'jordan@company.com' },
                        ].map(({ id, label, type, req, ph }) => (
                          <div key={id} className="space-y-1.5">
                            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em]" htmlFor={id}>
                              {label}
                            </label>
                            <input id={id} name={id} type={type} required={req}
                              value={(form as any)[id]} onChange={onChange} placeholder={ph}
                              className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition" />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em]" htmlFor="company">
                          Company *
                        </label>
                        <input id="company" name="company" type="text" required
                          value={form.company} onChange={onChange} placeholder="Acme Corp"
                          className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition" />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em]" htmlFor="size">
                            Team size
                          </label>
                          <select id="size" name="size" value={form.size} onChange={onChange}
                            className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition">
                            <option value="">Select size</option>
                            {companySizes.map(s => <option key={s} value={s}>{s} reps</option>)}
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em]" htmlFor="role">
                            Your role
                          </label>
                          <select id="role" name="role" value={form.role} onChange={onChange}
                            className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition">
                            <option value="">Select role</option>
                            {roles.map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em]" htmlFor="message">
                          What are you trying to solve?
                        </label>
                        <textarea id="message" name="message" rows={4}
                          value={form.message} onChange={onChange}
                          placeholder="e.g. We're ramping 8 AEs and struggling with consistent objection handling..."
                          className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition resize-none" />
                      </div>

                      <Button type="submit" size="lg" className="w-full gap-2" disabled={sending}>
                        {sending ? (
                          <>
                            <span className="h-4 w-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" />
                            Sending…
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            Send message — we respond same day
                          </>
                        )}
                      </Button>
                      <p className="text-center text-xs text-muted-foreground/50">
                        No spam. No sales cadences. Just a real conversation.
                      </p>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          CLOSING CTA
      ────────────────────────────────────────── */}
      <section className="py-40 px-6">
        <div className="max-w-4xl mx-auto text-center relative">
          {/* Glow using primary colour */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center -z-10">
            <div className="w-[700px] h-[280px] rounded-full bg-primary/10 blur-[120px]" />
          </div>
          <motion.div {...rise(0)}>
            <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-primary mb-8">
              Ready to close more deals?
            </p>
            <h2 className="text-5xl sm:text-7xl font-bold tracking-tight leading-[1.04] text-foreground">
              Every conversation
              <br /><span className="text-primary">makes you better.</span>
            </h2>
            <p className="mt-6 text-muted-foreground max-w-md mx-auto text-lg font-light">
              Join sales teams who practice with AI and see results.
            </p>
            <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button asChild size="lg" className="w-full sm:w-auto px-10 text-base h-14">
                <a href="/onboarding">
                  Get Started Free <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full sm:w-auto px-10 text-base h-14">
                <a href="#contact">Book a Demo</a>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}