"use client";

import React, { useEffect, useState, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CallLoadingModal } from "@/features/leads/components/CallLoadingModal";
import { getLead, getScoutingReport } from "@/features/leads/api/index";
import { generatePersonaFromLead } from "@/features/personas/api";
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
import type { Lead, ScoutingReport, Persona, CreateTrainingSessionInput } from "@/types";
import { normalizeBig5To100 } from "@/lib/big5Display";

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
  conscientiousness: { label: "Conscientiousness",  desc: "Discipline & reliability",  color: "#6366F1" },
  extraversion:      { label: "Extraversion",       desc: "Sociability & energy",      color: "#F59E0B" },
  agreeableness:     { label: "Agreeableness",      desc: "Cooperativeness & empathy", color: "#22C55E" },
  neuroticism:       { label: "Neuroticism",        desc: "Emotional sensitivity",     color: "#E53935" },
};

const DISC_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  D: { label: "Dominant",       color: "#E53935", bg: "rgba(229,57,53,0.12)"  },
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

// ── Sub-components ────────────────────────────────────────────────────────────

function OceanBar({ traitKey, value }: { traitKey: string; value: number }) {
  const score100 = normalizeBig5To100(value);
  const meta = OCEAN_LABELS[traitKey] ?? { label: traitKey, desc: "", color: "#E53935" };
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div>
          <span className="text-sm font-semibold text-foreground">{meta.label}</span>
          <span className="text-xs text-muted-foreground ml-2">{meta.desc}</span>
        </div>
        <span className="text-sm font-bold tabular-nums" style={{ color: meta.color }}>
          {score100}/100
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${score100}%`, background: meta.color }}
        />
      </div>
    </div>
  );
}

function StepBadge({ n, label, done }: { n: number; label: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold"
        style={{
          background: done ? "var(--sn-red)" : "hsl(var(--muted))",
          color: done ? "#fff" : "var(--sn-text-2)",
        }}
      >
        {done ? "✓" : n}
      </div>
      <span className="text-xs font-medium" style={{ color: done ? "var(--sn-text-1)" : "var(--sn-text-2)" }}>
        {label}
      </span>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function TrainingPreparationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getToken, user } = useAuthStore();

  const mode   = searchParams.get("mode");   // 'ai-practice' | 'lead'
  const leadId = searchParams.get("leadId");
  const preparationBackHref = mode === "lead" ? "/leads" : "/training";

  const [scenario,           setScenario]           = useState<Scenario>(MOCK_SCENARIO);
  const [loadedPersona,      setLoadedPersona]       = useState<Persona | null>(null);
  const [preloadedPersonaId, setPreloadedPersonaId]  = useState<string | null>(null);
  const [isPersonaGenerating,setIsPersonaGenerating] = useState(false);
  const [timeLeft,           setTimeLeft]            = useState(90);
  const [isCallActive,       setIsCallActive]        = useState(false);
  const [sessionId,          setSessionId]           = useState<string | null>(null);
  const [loading,            setLoading]             = useState(true);
  const [error,              setError]               = useState<string | null>(null);
  const [authToken,          setAuthToken]           = useState<string>("");
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>("outbound");
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>("typical");

  const hasStartedGenRef = useRef(false);

  // ── Init ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      const token = await getToken();
      if (!token) {
        setError("Authentication required. Please log in.");
        setLoading(false);
        return;
      }
      setAuthToken(token);

      if (mode === "lead" && leadId) {
        // Mark generating BEFORE the await so the skeleton shows immediately
        setIsPersonaGenerating(true);
        await loadLeadScenario(leadId, token);
        if (!hasStartedGenRef.current) {
          hasStartedGenRef.current = true;
          preloadPersonaInBackground(leadId, token);
        }
      } else {
        // ai-practice or no mode — use mock scenario
        setScenario(MOCK_SCENARIO);
      }
      setLoading(false);
    };
    init();
  }, [mode, leadId, getToken]);

  // ── Load lead scenario ─────────────────────────────────────────────────────
  const loadLeadScenario = async (id: string, token: string) => {
    try {
      const [lead, report] = await Promise.allSettled([
        getLead(id, { token }),
        getScoutingReport(id, { token }),
      ]);

      const leadData  = lead.status  === "fulfilled" ? lead.value  : null;
      const reportData = report.status === "fulfilled" ? report.value : null;

      if (!leadData) return; // fall back to mock scenario

      const name    = leadData.full_name || `${leadData.first_name || ""} ${leadData.last_name || ""}`.trim() || "Customer";
      const company = leadData.company_name || "Company";
      const role    = leadData.job_title    || "Decision Maker";

      const insights: string[] = [];
      if (reportData?.conversation?.pain_points)  insights.push(...reportData.conversation.pain_points);
      if (reportData?.professional?.current_role)  insights.push(`Current Role: ${reportData.professional.current_role}`);
      if (reportData?.professional?.current_company) insights.push(`Works at: ${reportData.professional.current_company}`);
      if (insights.length === 0)                   insights.push(`Works at ${company}`);

      const talkingPoints: string[] = reportData?.conversation?.ice_breakers || [];
      if (talkingPoints.length === 0) talkingPoints.push("Address key pain points", "Demonstrate value proposition");

      const objections = reportData?.conversation?.topics_to_avoid ?? ["price-sensitivity", "implementation-timeline"];
      const product    = reportData?.professional?.skills?.[0]      ?? "Product/Service";

      setScenario({
        customer: {
          name,
          company,
          role,
          product,
          aiFindings: reportData?.executive_summary ?? "AI analysis in progress…",
          gender:     leadData.gender,
          linkedinUrl: leadData.linkedin_url,
        },
        insights:   insights.slice(0, 6),
        playbook: {
          talkingPoints: talkingPoints.slice(0, 5),
          objections:    objections.slice(0, 4),
        },
      });
    } catch (e) {
      console.warn("[Prep] loadLeadScenario failed, keeping mock:", e);
    }
  };

  // ── Background persona generation ─────────────────────────────────────────
  const preloadPersonaInBackground = async (id: string, token: string) => {
    setIsPersonaGenerating(true);
    try {
      const persona = await generatePersonaFromLead(id, {
        token,
        useScoutingReport: true,
        llmProvider: "openai",
      });
      setPreloadedPersonaId(String(persona.id));
      setLoadedPersona(persona);
    } catch (err) {
      console.warn("[Prep] Background persona gen failed:", err);
      // Don't crash; we'll handle at call time
    } finally {
      setIsPersonaGenerating(false);
    }
  };

  // ── Countdown (display only — no auto-start) ─────────────────────────────
  useEffect(() => {
    if (loading || isCallActive || timeLeft <= 0) return;
    const t = setInterval(() => setTimeLeft(p => (p <= 1 ? 0 : p - 1)), 1000);
    return () => clearInterval(t);
  }, [timeLeft, loading, isCallActive]);

  const handleAddTime = () => setTimeLeft(p => p + 30);

  // ── Start call ────────────────────────────────────────────────────────────
  const handleStartCall = async () => {
    if (isCallActive && sessionId) return;
    try {
      const token = authToken || await getToken() || "";
      if (!token) { setError("Session expired. Please reload."); return; }

      const userId = user?.id || "";

      let finalPersonaId = preloadedPersonaId;

      if (mode === "lead" && leadId && !finalPersonaId) {
        // Blocking fallback generation
        setIsPersonaGenerating(true);
        try {
          const p = await generatePersonaFromLead(leadId, {
            token,
            useScoutingReport: true,
            llmProvider: "openai",
          });
          finalPersonaId = String(p.id);
          setPreloadedPersonaId(finalPersonaId);
          setLoadedPersona(p);
        } catch (e) {
          console.error("[Prep] Blocking persona gen failed:", e);
          // Proceed without persona — voice agent uses generic fallback
        } finally {
          setIsPersonaGenerating(false);
        }
      }

      const sessionData: CreateTrainingSessionInput = {
        user_id:      userId,
        persona_id:   finalPersonaId ?? undefined,
        session_type: "voice",
        lead_id:      mode === "lead" ? leadId || undefined : undefined,
        metadata:     {
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
      };

      const session = await createTrainingSession(sessionData, { token });
      setSessionId(session.id);
      setIsCallActive(true);
    } catch (err: any) {
      console.error("[Prep] Start call failed:", err);
      setError(err.message || "Failed to start training session. Please retry.");
    }
  };

  const handleCloseCall = async (sid?: string) => {
    setIsCallActive(false);
    const targetId = sid || sessionId;
    if (targetId) {
      router.push(`/training/${targetId}/results?mode=${mode ?? "lead"}`);
    } else {
      router.push("/training");
    }
  };

  // ── OCEAN helpers ─────────────────────────────────────────────────────────
  const oceanTraits = loadedPersona?.big5_traits;
  const discKey     = (loadedPersona?.disc_type as "D" | "I" | "S" | "C") ?? null;
  const discMeta    = discKey ? DISC_LABELS[discKey] : null;
  const timerLow    = timeLeft <= 15;

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--sn-bg-deep, hsl(var(--background)))" }}>
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-2 border-t-transparent animate-spin mx-auto mb-4"
            style={{ borderColor: "var(--sn-red) transparent transparent transparent" }} />
          <p className="text-sm font-medium" style={{ color: "var(--sn-text-2)" }}>Loading scenario…</p>
        </div>
      </div>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--sn-bg-deep, hsl(var(--background)))" }}>
        <div className="rounded-2xl p-8 text-center max-w-sm w-full border"
          style={{ background: "var(--sn-bg-card, hsl(var(--card)))", borderColor: "var(--sn-border)" }}>
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ background: "rgba(229,57,53,0.12)" }}>
            <span className="text-2xl">⚠️</span>
          </div>
          <h2 className="text-lg font-bold mb-2" style={{ color: "var(--sn-text-1)" }}>Setup Error</h2>
          <p className="text-sm mb-6" style={{ color: "var(--sn-text-2)" }}>{error}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => { setError(null); handleStartCall(); }}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white"
              style={{ background: "var(--sn-red)" }}
            >
              Retry
            </button>
            <button
              onClick={() => router.back()}
              className="px-4 py-2 rounded-xl text-sm font-bold"
              style={{ background: "var(--sn-bg-elevated)", color: "var(--sn-text-1)", border: "1px solid var(--sn-border)" }}
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--sn-bg-deep)" }}>
        <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: "var(--sn-red) transparent transparent transparent" }} />
      </div>
    }>
      <div className="min-h-screen" style={{ background: "hsl(var(--background))", color: "hsl(var(--foreground))" }}>

        {/* ── Header ── */}
        <div style={{ background: "hsl(var(--card))", borderBottom: "1px solid hsl(var(--border))" }}
          className="py-4 px-8">
          <div className="max-w-[min(100%,92rem)] w-full mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">
              <TrainingFlowBackButton
                href={preparationBackHref}
                ariaLabel={mode === "lead" ? "Back to Lead Library" : "Back to Practice Hub"}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ background: "var(--sn-red)" }} />
                  <span className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--sn-red)" }}>
                    Preparation Phase
                  </span>
                </div>
                <p className="text-xs mt-0.5" style={{ color: "hsl(var(--muted-foreground))" }}>Practice Call Setup</p>
              </div>
            </div>

            {/* Step breadcrumb */}
            <div className="flex items-center gap-3">
              <StepBadge n={1} label="Prep" done />
              <div className="w-8 h-px" style={{ background: "hsl(var(--border))" }} />
              <StepBadge n={2} label="Call" />
              <div className="w-8 h-px" style={{ background: "hsl(var(--border))" }} />
              <StepBadge n={3} label="Results" />
            </div>
          </div>
        </div>

        {/* ── Content ── */}
        <div className="max-w-[min(100%,92rem)] w-full mx-auto px-8 py-8 space-y-6">

          {/* Timer row */}
          <div className="flex justify-end">
            <div className="flex items-center gap-3 px-5 py-2.5 rounded-xl border shadow-sm"
              style={{ background: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}>
              <span className="text-sm" style={{ color: "hsl(var(--muted-foreground))" }}>Prep time</span>
              <span className={`text-3xl font-black tabular-nums transition-colors ${timerLow ? "animate-pulse" : ""}`}
                style={{ color: timerLow ? "var(--sn-red)" : "hsl(var(--primary))" }}>
                {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
              </span>
              <button
                onClick={handleAddTime}
                className="px-3 py-1.5 rounded-lg text-sm font-bold text-white transition-opacity hover:opacity-90"
                style={{ background: "var(--sn-red)" }}
              >
                + 30s
              </button>
            </div>
          </div>

          {/* 3-column grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* Col 1 — Customer Overview */}
            <div className="rounded-2xl p-6 border"
              style={{ background: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}>
              <h2 className="text-xs font-bold uppercase tracking-widest mb-4 pb-3 border-b"
                style={{ color: "hsl(var(--foreground))", borderColor: "hsl(var(--border))" }}>
                Customer Overview
              </h2>
              <div className="space-y-4">
                {[
                  { label: "Name",             value: scenario.customer.name    },
                  { label: "Company",          value: scenario.customer.company },
                  { label: "Role",             value: scenario.customer.role    },
                  { label: "Product Interest", value: scenario.customer.product },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-[10px] font-semibold uppercase tracking-widest mb-1"
                      style={{ color: "hsl(var(--muted-foreground))" }}>{label}</p>
                    <p className="text-sm font-semibold" style={{ color: "hsl(var(--foreground))" }}>{value}</p>
                  </div>
                ))}
                <div className="pt-3 mt-3 border-t" style={{ borderColor: "hsl(var(--border))" }}>
                  <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
                    style={{ color: "hsl(var(--muted-foreground))" }}>AI Findings</p>
                  <div className="rounded-lg p-3 text-sm leading-relaxed"
                    style={{ background: "hsl(var(--muted))", color: "hsl(var(--foreground))" }}>
                    {scenario.customer.aiFindings}
                  </div>
                </div>
              </div>
            </div>

            {/* Col 2 — Research Insights */}
            <div className="rounded-2xl p-6 border"
              style={{ background: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}>
              <h2 className="text-xs font-bold uppercase tracking-widest mb-4 pb-3 border-b"
                style={{ color: "hsl(var(--foreground))", borderColor: "hsl(var(--border))" }}>
                Research Insights
              </h2>
              <ul className="space-y-3">
                {scenario.insights.map((ins, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0"
                      style={{ background: "var(--sn-red)" }} />
                    <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--foreground))" }}>{ins}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 3 — Playbook */}
            <div className="rounded-2xl p-6 border"
              style={{ background: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}>
              <h2 className="text-xs font-bold uppercase tracking-widest mb-4 pb-3 border-b"
                style={{ color: "hsl(var(--foreground))", borderColor: "hsl(var(--border))" }}>
                Playbook Highlights
              </h2>
              <div className="space-y-5">
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-widest mb-3"
                    style={{ color: "var(--sn-red)" }}>Key Talking Points</h3>
                  <ul className="space-y-2">
                    {scenario.playbook.talkingPoints.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm" style={{ color: "hsl(var(--foreground))" }}>
                        <span style={{ color: "var(--sn-red)" }} className="font-bold mt-0.5">•</span>
                        {pt}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-widest mb-3"
                    style={{ color: "hsl(var(--foreground))" }}>Expected Objections</h3>
                  <div className="flex flex-wrap gap-2">
                    {scenario.playbook.objections.map((obj, i) => (
                      <span key={i} className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                        style={{ background: "rgba(229,57,53,0.08)", color: "var(--sn-red)", borderColor: "rgba(229,57,53,0.2)" }}>
                        {obj.replace(/-/g, " ")}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── OCEAN Behavioral Profile ── */}
          <div className="rounded-2xl p-6 border relative overflow-hidden"
            style={{ background: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}>

            {/* Header row */}
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-widest"
                  style={{ color: "hsl(var(--foreground))" }}>
                  OCEAN Behavioral Profile
                </h2>
                {isPersonaGenerating && (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium"
                    style={{ background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)" }}>
                    <span className="w-3 h-3 rounded-full border border-t-transparent animate-spin"
                      style={{ borderColor: "#3B82F6 transparent transparent transparent" }} />
                    Generating AI persona…
                  </div>
                )}
                {loadedPersona && !isPersonaGenerating && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: "rgba(34,197,94,0.1)", color: "#22C55E", border: "1px solid rgba(34,197,94,0.2)" }}>
                    ✓ Persona Ready
                  </div>
                )}
              </div>

              {/* DISC + Type badges */}
              {loadedPersona && (
                <div className="flex items-center gap-2">
                  {discMeta && (
                    <span className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: discMeta.bg, color: discMeta.color, border: `1px solid ${discMeta.color}33` }}>
                      DISC: {discKey} — {discMeta.label}
                    </span>
                  )}
                  {loadedPersona.personality_type_16 && (
                    <span className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(229,58,54,0.1)", color: "#E53A36", border: "1px solid rgba(229,58,54,0.2)" }}>
                      {loadedPersona.personality_type_16}
                    </span>
                  )}
                  {loadedPersona.persona_cluster && (
                    <span className="px-3 py-1.5 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(245,158,11,0.1)", color: "#F59E0B", border: "1px solid rgba(245,158,11,0.2)" }}>
                      {loadedPersona.persona_cluster}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Body */}
            {!loadedPersona && !isPersonaGenerating ? (
              <div className="text-center py-8">
                <p className="text-sm" style={{ color: "hsl(var(--muted-foreground))" }}>
                  {mode === "lead"
                    ? "Persona analysis will appear here once generation completes."
                    : "Select a lead to view their behavioral profile."}
                </p>
              </div>
            ) : isPersonaGenerating && !loadedPersona ? (
              <div className="space-y-3">
                {Object.keys(OCEAN_LABELS).map(k => (
                  <div key={k} className="animate-pulse">
                    <div className="flex justify-between mb-1">
                      <div className="h-4 w-32 rounded" style={{ background: "hsl(var(--muted))" }} />
                      <div className="h-4 w-8  rounded" style={{ background: "hsl(var(--muted))" }} />
                    </div>
                    <div className="h-2 rounded-full" style={{ background: "hsl(var(--muted))" }} />
                  </div>
                ))}
              </div>
            ) : oceanTraits ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left: OCEAN bars */}
                <div className="space-y-4">
                  {Object.entries(oceanTraits).map(([k, v]) => (
                    <OceanBar key={k} traitKey={k} value={v as number} />
                  ))}
                </div>

                {/* Right: Persona details */}
                <div className="space-y-4">
                  {loadedPersona?.tone && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Communication Tone</p>
                      <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--foreground))" }}>
                        {loadedPersona.tone}
                      </p>
                    </div>
                  )}
                  {loadedPersona?.background && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Background & Context</p>
                      <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--foreground))" }}>
                        {loadedPersona.background}
                      </p>
                    </div>
                  )}
                  {loadedPersona?.objection_patterns && loadedPersona.objection_patterns.length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest mb-2"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Likely Objection Patterns</p>
                      <div className="flex flex-wrap gap-2">
                        {loadedPersona.objection_patterns.slice(0, 4).map((obj, i) => (
                          <span key={i} className="px-2.5 py-1 rounded-lg text-xs font-medium border"
                            style={{ background: "rgba(229,57,53,0.07)", color: "var(--sn-red)", borderColor: "rgba(229,57,53,0.2)" }}>
                            {obj}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Gender / Voice info */}
                  {(loadedPersona?.gender || scenario.customer.gender) && (
                    <div className="flex items-center gap-2 pt-2">
                      <span className="text-[10px] font-semibold uppercase tracking-widest"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Voice:</span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                        style={{ background: "rgba(59,130,246,0.1)", color: "#3B82F6", border: "1px solid rgba(59,130,246,0.2)" }}>
                        {(loadedPersona?.gender || scenario.customer.gender)?.toUpperCase()} — AI modulated
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Persona ready but no big5 traits */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  {loadedPersona?.tone && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Communication Tone</p>
                      <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--foreground))" }}>{loadedPersona.tone}</p>
                    </div>
                  )}
                  {loadedPersona?.background && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
                        style={{ color: "hsl(var(--muted-foreground))" }}>Background</p>
                      <p className="text-sm leading-relaxed" style={{ color: "hsl(var(--foreground))" }}>{loadedPersona.background}</p>
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-sm" style={{ color: "hsl(var(--muted-foreground))" }}>
                    Personality: {loadedPersona?.personality_type_16 || "Analyzing…"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Practice call: direction (left) + difficulty (right); start full width below */}
          <div
            className="mx-auto w-full max-w-5xl rounded-2xl border p-5 sm:p-6"
            style={{ borderColor: "hsl(var(--border))", background: "hsl(var(--card))" }}
          >
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
              <div className="min-w-0 lg:pr-2">
                <CallDirectionSelector
                  idPrefix="prep-flow"
                  value={callPracticeDirection}
                  onChange={setCallPracticeDirection}
                  cardLayout="stacked"
                />
              </div>
              <div
                className="min-w-0 border-t pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0"
                style={{ borderColor: "hsl(var(--border))" }}
              >
                <TrainingCaseSelector
                  idPrefix="prep-flow-case"
                  value={trainingPracticeCase}
                  onChange={setTrainingPracticeCase}
                  cardLayout="stacked"
                />
              </div>
            </div>
            <div
              className="mt-8 flex flex-col items-center gap-3 border-t pt-6 text-center"
              style={{ borderColor: "hsl(var(--border))" }}
            >
              {isPersonaGenerating && (
                <p className="max-w-md text-xs font-medium leading-relaxed" style={{ color: "hsl(var(--muted-foreground))" }}>
                  Building OCEAN persona profile — call will unlock once ready
                </p>
              )}
              <button
                type="button"
                onClick={handleStartCall}
                disabled={loading || isPersonaGenerating}
                className="flex w-full max-w-xl items-center justify-center gap-3 rounded-xl px-8 py-4 text-base font-bold text-white shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background: "var(--sn-red)",
                  boxShadow: isPersonaGenerating ? "none" : "0 4px 0 0 #b71c1c",
                }}
                onMouseEnter={(e) => !isPersonaGenerating && (e.currentTarget.style.filter = "brightness(1.1)")}
                onMouseLeave={(e) => (e.currentTarget.style.filter = "")}
                onMouseDown={(e) => !isPersonaGenerating && (e.currentTarget.style.transform = "translateY(2px)")}
                onMouseUp={(e) => (e.currentTarget.style.transform = "")}
              >
                {isPersonaGenerating ? (
                  <>
                    <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Analyzing Persona…
                  </>
                ) : (
                  "START PRACTICE CALL →"
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── Call Modal ── */}
        {isCallActive && sessionId && (
          <CallLoadingModal
            isOpen={isCallActive}
            sessionId={sessionId}
            token={authToken}
            leadName={scenario.customer.name}
            leadRole={scenario.customer.role}
            leadCompany={scenario.customer.company}
            onClose={handleCloseCall}
          />
        )}
      </div>
    </Suspense>
  );
}
