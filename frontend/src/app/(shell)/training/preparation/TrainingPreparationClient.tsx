"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Brain,
  Check,
  Clock,
  Lightbulb,
  Mic,
  Sparkles,
  UserRound,
} from "lucide-react";
import { CallLoadingModal } from "@/features/training/components/CallLoadingModal";
import { createTrainingSession } from "@/features/training/api";
import { useAuthStore } from "@/store/authStore";
import { TrainingFlowBackButton } from "@/components/navigation/TrainingFlowBackButton";
import {
  CallDirectionSelector,
  type CallDirection,
} from "@/features/training/components/CallDirectionSelector";
import {
  TrainingCaseSelector,
  type TrainingCallCase,
} from "@/features/training/components/TrainingCaseSelector";
import type { Persona, CreateTrainingSessionInput } from "@/types";
import { normalizeBig5To100 } from "@/lib/big5Display";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Scenario {
  customer: {
    name: string;
    company: string;
    role: string;
    product: string;
    aiFindings: string;
    gender?: string;
    linkedinUrl?: string;
  };
  insights: string[];
  playbook: {
    talkingPoints: string[];
    objections: string[];
  };
}

const OCEAN_LABELS: Record<string, { label: string; desc: string; color: string }> = {
  openness:          { label: "Openness",          desc: "Curiosity & creativity",    color: "#3B82F6" },
  conscientiousness: { label: "Conscientiousness",  desc: "Discipline & reliability",  color: "#3B82F6" },
  extraversion:      { label: "Extraversion",       desc: "Sociability & energy",      color: "#F59E0B" },
  agreeableness:     { label: "Agreeableness",      desc: "Cooperativeness & empathy", color: "#22C55E" },
  neuroticism:       { label: "Neuroticism",        desc: "Emotional sensitivity",     color: "#2dd4bf" },
};

const DISC_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  D: { label: "Dominant",       color: "#2dd4bf", bg: "rgba(45,212,191,0.12)"  },
  I: { label: "Influential",    color: "#F59E0B", bg: "rgba(245,158,11,0.12)" },
  S: { label: "Steady",         color: "#22C55E", bg: "rgba(34,197,94,0.12)"  },
  C: { label: "Conscientious",  color: "#3B82F6", bg: "rgba(59,130,246,0.12)" },
};

const MOCK_SCENARIO: Scenario = {
  customer: {
    name: "Alex Morgan",
    company: "TechCorp Inc.",
    role: "VP of Operations",
    product: "Enterprise Software",
    aiFindings: "Data-driven decision maker who values concrete ROI. Responds well to case studies and measurable outcomes.",
  },
  insights: [
    "Looking to reduce operational costs by 30%",
    "Team recently scaled from 5 to 20 members",
    "Pain point: manual data entry consuming 10+ hrs/week",
    "Decision criteria: ROI, implementation speed, support quality",
  ],
  playbook: {
    talkingPoints: [
      "Lead with cost-savings value proposition",
      "Emphasise automation and time recapture",
      "Share case studies from similar company sizes",
    ],
    objections: ["price-sensitivity", "implementation-timeline", "team-training"],
  },
};

const PREP_STEPS = [
  { n: 1, label: "Prep", active: true },
  { n: 2, label: "Call", active: false },
  { n: 3, label: "Results", active: false },
] as const;

// ── Sub-components ────────────────────────────────────────────────────────────

function buyerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? "B") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function formatTag(value: string): string {
  return value.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function PrepStepper() {
  return (
    <div className="hidden items-center gap-2 sm:flex" aria-label="Practice flow steps">
      {PREP_STEPS.map((step, index) => (
        <React.Fragment key={step.n}>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                step.active
                  ? "bg-[color:var(--blue)] text-white"
                  : "bg-[color:var(--s3)] text-[color:var(--t3)]",
              )}
            >
              {step.active ? <Check className="h-3.5 w-3.5" aria-hidden /> : step.n}
            </span>
            <span
              className={cn(
                "text-[12px] font-medium",
                step.active ? "text-[color:var(--t1)]" : "text-[color:var(--t3)]",
              )}
            >
              {step.label}
            </span>
          </div>
          {index < PREP_STEPS.length - 1 ? (
            <span className="h-px w-6 bg-white/[0.08]" aria-hidden />
          ) : null}
        </React.Fragment>
      ))}
    </div>
  );
}

function PrepTimer({
  timeLeft,
  timerLow,
  onAddTime,
}: {
  timeLeft: number;
  timerLow: boolean;
  onAddTime: () => void;
}) {
  const minutes = Math.floor(timeLeft / 60);
  const seconds = (timeLeft % 60).toString().padStart(2, "0");

  return (
    <div className="flex items-center gap-3 rounded-xl bg-[color:var(--s3)]/55 px-4 py-2.5">
      <Clock className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-[color:var(--t3)]">Prep time</p>
        <p
          className={cn(
            "text-[22px] font-bold tabular-nums leading-none text-[color:var(--blue)]",
            timerLow && "animate-pulse text-amber-400",
          )}
        >
          {minutes}:{seconds}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={onAddTime}
        className="h-8 shrink-0 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
      >
        + 30s
      </Button>
    </div>
  );
}

function BriefingColumn({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: typeof UserRound;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-5 py-5 sm:px-6 sm:py-6">
      <div className="flex items-start gap-3 border-b border-white/[0.06] pb-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">{title}</h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function OceanBar({ traitKey, value }: { traitKey: string; value: number }) {
  const score100 = normalizeBig5To100(value);
  const meta = OCEAN_LABELS[traitKey] ?? { label: traitKey, desc: "", color: "#2dd4bf" };
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[13px] font-semibold text-[color:var(--t1)]">{meta.label}</span>
          <span className="ml-2 text-[11px] text-[color:var(--t3)]">{meta.desc}</span>
        </div>
        <span className="shrink-0 text-[13px] font-bold tabular-nums" style={{ color: meta.color }}>
          {score100}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${score100}%`, background: meta.color }}
        />
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function TrainingPreparationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getToken, user } = useAuthStore();

  const mode = searchParams.get("mode") ?? "practice";
  const preparationBackHref = "/training";

  const [scenario,           setScenario]           = useState<Scenario>(MOCK_SCENARIO);
  const [loadedPersona]      = useState<Persona | null>(null);
  const [timeLeft,           setTimeLeft]            = useState(90);
  const [isCallActive,       setIsCallActive]        = useState(false);
  const [sessionId,          setSessionId]           = useState<string | null>(null);
  const [loading,            setLoading]             = useState(true);
  const [error,              setError]               = useState<string | null>(null);
  const [authToken,          setAuthToken]           = useState<string>("");
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>("outbound");
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>("typical");

  useEffect(() => {
    const init = async () => {
      const token = await getToken();
      if (!token) {
        setError("Authentication required. Please log in.");
        setLoading(false);
        return;
      }
      setAuthToken(token);
      setScenario(MOCK_SCENARIO);
      setLoading(false);
    };
    void init();
  }, [getToken]);

  useEffect(() => {
    if (loading || isCallActive || timeLeft <= 0) return;
    const t = setInterval(() => setTimeLeft((p) => (p <= 1 ? 0 : p - 1)), 1000);
    return () => clearInterval(t);
  }, [timeLeft, loading, isCallActive]);

  const handleAddTime = () => setTimeLeft((p) => p + 30);

  const handleStartCall = async () => {
    if (isCallActive && sessionId) return;
    try {
      const token = authToken || (await getToken()) || "";
      if (!token) {
        setError("Session expired. Please reload.");
        return;
      }

      const userId = user?.id || "";

      const sessionData: CreateTrainingSessionInput = {
        user_id: userId,
        persona_id: undefined,
        session_type: "voice",
        lead_id: undefined,
        metadata: {
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
      };

      const session = await createTrainingSession(sessionData, { token });
      setSessionId(session.id);
      setIsCallActive(true);
    } catch (err: unknown) {
      console.error("[Prep] Start call failed:", err);
      const message = err instanceof Error ? err.message : "Failed to start training session. Please retry.";
      setError(message);
    }
  };

  const handleCloseCall = async (sid?: string) => {
    setIsCallActive(false);
    const targetId = sid || sessionId;
    if (targetId) {
      router.push(`/training/${targetId}/results?mode=${encodeURIComponent(mode)}`);
    } else {
      router.push("/training");
    }
  };

  const oceanTraits = loadedPersona?.big5_traits;
  const discKey = (loadedPersona?.disc_type as "D" | "I" | "S" | "C") ?? null;
  const discMeta = discKey ? DISC_LABELS[discKey] : null;
  const timerLow = timeLeft <= 15;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[color:var(--blue)] border-t-transparent" />
          <p className="text-[13px] font-medium text-[color:var(--t2)]">Loading your call brief…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6">
        <div className="w-full max-w-sm rounded-2xl bg-[color:var(--s2)]/70 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-2xl">
            ⚠️
          </div>
          <h2 className="text-lg font-semibold text-[color:var(--t1)]">Setup error</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              type="button"
              onClick={() => {
                setError(null);
                void handleStartCall();
              }}
              className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
            >
              Retry
            </Button>
            <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-lg">
              Go back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[color:var(--blue)] border-t-transparent" />
        </div>
      }
    >
      <div className="w-full text-[color:var(--t1)]">
        {/* Header */}
        <header className="border-b border-white/[0.06] bg-[color:var(--s2)]/25 px-5 py-4 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <TrainingFlowBackButton href={preparationBackHref} ariaLabel="Back to Practice Hub" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                    Preparation
                  </p>
                </div>
                <h1 className="mt-1 text-[1.35rem] font-semibold leading-tight tracking-tight text-[color:var(--t1)]">
                  Review your call brief
                </h1>
                <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Read the buyer context below, choose your call setup, then start when you are ready.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <PrepStepper />
              <PrepTimer timeLeft={timeLeft} timerLow={timerLow} onAddTime={handleAddTime} />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-5 py-6 sm:px-8 sm:py-8">
          {/* Buyer hero */}
          <section className="rounded-2xl bg-[color:var(--s2)]/45 p-5 sm:p-6">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
              You will speak with
            </p>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[15px] font-bold text-[color:var(--blue)] ring-2 ring-[color:var(--blue)]/15">
                {buyerInitials(scenario.customer.name)}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[20px] font-semibold leading-tight">{scenario.customer.name}</h2>
                <p className="mt-1 text-[14px] text-[color:var(--t2)]">
                  {scenario.customer.role} · {scenario.customer.company}
                </p>
                <p className="mt-1 text-[13px] text-[color:var(--t3)]">
                  Interested in {scenario.customer.product}
                </p>
              </div>
              <div className="flex items-center gap-2 self-start rounded-xl bg-[color:var(--s3)]/55 px-3 py-2 text-[12px] text-[color:var(--t2)]">
                <Mic className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                Voice practice call
              </div>
            </div>
          </section>

          {/* Briefing dossier */}
          <section className="overflow-hidden rounded-2xl bg-[color:var(--s2)]/45">
            <div className="grid divide-y divide-white/[0.06] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              <BriefingColumn
                icon={UserRound}
                title="Customer overview"
                subtitle="Who they are and what Hatch found"
              >
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { label: "Name", value: scenario.customer.name },
                    { label: "Company", value: scenario.customer.company },
                    { label: "Role", value: scenario.customer.role },
                    { label: "Product interest", value: scenario.customer.product },
                  ].map(({ label, value }) => (
                    <div key={label} className="rounded-xl bg-[color:var(--s3)]/45 px-3 py-2.5">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                        {label}
                      </dt>
                      <dd className="mt-1 text-[13px] font-medium text-[color:var(--t1)]">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 border-t border-white/[0.06] pt-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                    <p className="text-[12px] font-semibold text-[color:var(--t1)]">Hatch findings</p>
                  </div>
                  <p className="rounded-xl bg-[color:var(--s3)]/55 px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                    {scenario.customer.aiFindings}
                  </p>
                </div>
              </BriefingColumn>

              <BriefingColumn
                icon={Lightbulb}
                title="Research insights"
                subtitle="Signals to reference on the call"
              >
                <ul className="divide-y divide-white/[0.06]">
                  {scenario.insights.map((ins, i) => (
                    <li key={i} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                      <span className="text-[13px] leading-relaxed text-[color:var(--t2)]">{ins}</span>
                    </li>
                  ))}
                </ul>
              </BriefingColumn>

              <BriefingColumn
                icon={BookOpen}
                title="Playbook highlights"
                subtitle="Angles and objections to expect"
              >
                <div className="space-y-5">
                  <div>
                    <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                      Key talking points
                    </p>
                    <ul className="space-y-2.5">
                      {scenario.playbook.talkingPoints.map((pt, i) => (
                        <li key={i} className="flex gap-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[10px] font-semibold tabular-nums text-[color:var(--t1)]">
                            {i + 1}
                          </span>
                          <span className="pt-0.5">{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="border-t border-white/[0.06] pt-4">
                    <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                      Expected objections
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {scenario.playbook.objections.map((obj, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t2)]"
                        >
                          {formatTag(obj)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </BriefingColumn>
            </div>
          </section>

          {/* OCEAN behavioral profile */}
          <section className="rounded-2xl bg-[color:var(--s2)]/45 p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-white/[0.06] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300">
                  <Brain className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Behavioral profile</h2>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                    OCEAN traits when a persona is linked
                  </p>
                </div>
              </div>
              {loadedPersona ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    Persona ready
                  </span>
                  {discMeta ? (
                    <span
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      style={{ background: discMeta.bg, color: discMeta.color }}
                    >
                      DISC {discKey} · {discMeta.label}
                    </span>
                  ) : null}
                  {loadedPersona.personality_type_16 ? (
                    <span className="rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
                      {loadedPersona.personality_type_16}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {!loadedPersona ? (
              <p className="mt-5 text-center text-[13px] leading-relaxed text-[color:var(--t3)]">
                Optional behavioral profiles appear here when linked to a persona. This session uses the scenario brief above.
              </p>
            ) : oceanTraits ? (
              <div className="mt-5 grid gap-6 lg:grid-cols-2 lg:divide-x lg:divide-white/[0.06]">
                <div className="space-y-4 lg:pr-6">
                  {Object.entries(oceanTraits).map(([k, v]) => (
                    <OceanBar key={k} traitKey={k} value={v as number} />
                  ))}
                </div>
                <div className="space-y-4 lg:pl-6">
                  {loadedPersona.tone ? (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                        Communication tone
                      </p>
                      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{loadedPersona.tone}</p>
                    </div>
                  ) : null}
                  {loadedPersona.background ? (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                        Background
                      </p>
                      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{loadedPersona.background}</p>
                    </div>
                  ) : null}
                  {loadedPersona.objection_patterns && loadedPersona.objection_patterns.length > 0 ? (
                    <div>
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                        Likely objection patterns
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {loadedPersona.objection_patterns.slice(0, 4).map((obj, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[12px] text-[color:var(--t2)]"
                          >
                            {obj}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                {loadedPersona.tone ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                      Communication tone
                    </p>
                    <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{loadedPersona.tone}</p>
                  </div>
                ) : null}
                {loadedPersona.background ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                      Background
                    </p>
                    <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{loadedPersona.background}</p>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* Call setup */}
          <section className="overflow-hidden rounded-2xl bg-[color:var(--s2)]/45">
            <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6">
              <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Call setup</h2>
              <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                Choose direction and difficulty, then start your practice call.
              </p>
            </div>

            <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-white/[0.06]">
              <div className="px-5 py-5 sm:px-6 sm:py-6">
                <CallDirectionSelector
                  idPrefix="prep-flow"
                  value={callPracticeDirection}
                  onChange={setCallPracticeDirection}
                  cardLayout="stacked"
                />
              </div>
              <div className="border-t border-white/[0.06] px-5 py-5 sm:px-6 sm:py-6 lg:border-t-0">
                <TrainingCaseSelector
                  idPrefix="prep-flow-case"
                  value={trainingPracticeCase}
                  onChange={setTrainingPracticeCase}
                  cardLayout="stacked"
                />
              </div>
            </div>

            <div className="border-t border-white/[0.06] px-5 py-5 sm:px-6 sm:py-6">
              <Button
                type="button"
                onClick={() => void handleStartCall()}
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] text-[15px] font-semibold text-white hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Mic className="h-4 w-4" aria-hidden />
                Start practice call
              </Button>
            </div>
          </section>

          <p className="pb-4 text-center text-[11px] leading-relaxed text-[color:var(--t3)]">
            Briefing content is AI-generated from your scenario. Review it before you dial.
          </p>
        </main>

        {isCallActive && sessionId ? (
          <CallLoadingModal
            isOpen={isCallActive}
            sessionId={sessionId}
            token={authToken}
            leadName={scenario.customer.name}
            leadRole={scenario.customer.role}
            leadCompany={scenario.customer.company}
            onClose={handleCloseCall}
          />
        ) : null}
      </div>
    </Suspense>
  );
}
