"use client";

import React, { useEffect, useState, useRef,Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CallLoadingModal } from "@/features/leads/components/CallLoadingModal";

// Import API functions
import { getLead, getScoutingReport } from "@/features/leads/api/index";
import { generatePersonaFromLead } from "@/features/personas/api";
import { createTrainingSession } from "@/features/training/api";

// Import types
import type { Lead, ScoutingReport, Persona, CreateTrainingSessionInput } from "@/types";

interface Scenario {
  customer: {
    name: string;
    company: string;
    role: string;
    product: string;
    aiFindings: string;
  };
  insights: string[];
  playbook: {
    talkingPoints: string[];
    objections: string[];
  };
}

const MOCK_AI_PRACTICE_SCENARIO: Scenario = {
  customer: {
    name: "Sarah Johnson",
    company: "TechCorp Inc.",
    role: "Enterprise Sales Representative",
    product: "Enterprise Software",
    aiFindings: "Based on your input, Sarah appears to be a data-driven decision maker who values ROI and concrete examples.",
  },
  insights: [
    "Currently looking to reduce operational costs by 30%",
    "Recently expanded team from 5 to 15 people",
    "Pain point: Manual data entry taking 10 hours/week",
    "Decision criteria: ROI, ease of implementation",
  ],
  playbook: {
    talkingPoints: [
      "Lead with Enterprise Software value proposition and cost savings",
      "Emphasize scalability for growing teams",
      "Highlight automation features that save time",
      "Share case studies from similar company sizes",
    ],
    objections: [
      "implementation-timeline",
      "team-training-concerns",
      "price-sensitivity",
    ],
  },
};
export default function TrainingPreparationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const mode = searchParams.get("mode"); // 'ai-practice' or 'lead'
  const leadId = searchParams.get("leadId");

  const [scenario, setScenario] = useState<Scenario>(MOCK_AI_PRACTICE_SCENARIO);
  const [timeLeft, setTimeLeft] = useState(60);
  const [isCallActive, setIsCallActive] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [scenarioReady, setScenarioReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string>("");

  // 🚀 EAGER LOADING STATE: Store the Persona ID here once background gen finishes
  const [preloadedPersonaId, setPreloadedPersonaId] = useState<string | null>(null);
  const preloadedPersonaIdRef = useRef<string | null>(null); // for synchronous read in handleStartCall
  const [isPersonaGenerating, setIsPersonaGenerating] = useState(false);
  const hasStartedGeneration = useRef(false);

  // 1. INITIALIZATION & DATA FETCHING (non-blocking: show UI first, load in parallel)
  useEffect(() => {
    const initializePage = async () => {
      let token = localStorage.getItem("auth_token") ||
                  localStorage.getItem("token") ||
                  localStorage.getItem("accessToken") ||
                  localStorage.getItem("jwt");
      
      if (!token) {
        const supabaseKey = Object.keys(localStorage).find(key => 
          key.startsWith('sb-') && key.endsWith('-auth-token')
        );
        if (supabaseKey) {
          const supabaseAuth = localStorage.getItem(supabaseKey);
          if (supabaseAuth) {
            try {
              const authData = JSON.parse(supabaseAuth);
              token = authData.access_token || authData.token;
            } catch (e) {
              console.error("Failed to parse Supabase auth:", e);
            }
          }
        }
      }

      if (!token) {
        setError("Authentication required. Please log in first.");
        return;
      }

      setAuthToken(token);

      // A. Load scenario (runs in parallel with persona)
      loadScenarioData(token);

      // B. Start persona generation immediately in background
      if (mode === "lead" && leadId && !hasStartedGeneration.current) {
        hasStartedGeneration.current = true;
        preloadPersonaInBackground(leadId, token);
      }
    };

    initializePage();
  }, [mode, leadId]);

  // 2. BACKGROUND PERSONA GENERATOR
  const preloadPersonaInBackground = async (id: string, token: string) => {
    try {
      
      setIsPersonaGenerating(true);
      
      const persona = await generatePersonaFromLead(id, { 
        token,
        useScoutingReport: true, 
        llmProvider: "gemini"
      });
      const idStr = String(persona.id);
      preloadedPersonaIdRef.current = idStr;
      setPreloadedPersonaId(idStr);
    } catch (err) {
      console.error(" [Background] Persona generation failed:", err);
      // We don't error out the UI here; we'll handle it if/when they try to start call
    } finally {
      setIsPersonaGenerating(false);
    }
  };

  const loadScenarioData = async (token: string) => {
    try {
      setError(null);
      setTimeLeft(60);

      if (mode === "lead" && leadId) {
        await loadLeadScenario(leadId, token);
      } else if (mode === "ai-practice") {
        loadAIPracticeScenario();
      } else {
        setError("Invalid mode or missing leadId");
      }
      setScenarioReady(true);
    } catch (err: any) {
      console.error("Error loading scenario:", err);
      setError(err.message || "Failed to load scenario data");
    }
  };

  const loadLeadScenario = async (id: string, token: string) => {
    try {
      // Load lead and report in parallel
      const [lead, report] = await Promise.all([
        getLead(id, { token }),
        getScoutingReport(id, { token })
      ]);

      // Build scenario
      const customerName = lead.full_name || `${lead.first_name || ""} ${lead.last_name || ""}`.trim() || "Customer";
      const companyName = lead.company_name || "Company";
      const jobTitle = lead.job_title || "Decision Maker";
      
      const insights: string[] = [];
      if (report.conversation?.pain_points) insights.push(...report.conversation.pain_points);
      if (report.professional?.current_role) insights.push(`Current Role: ${report.professional.current_role}`);
      if (report.professional?.current_company) insights.push(`Works at: ${report.professional.current_company}`);
      
      if (insights.length === 0) insights.push(`Works at ${companyName}`);

      const talkingPoints: string[] = [];
      if (report.conversation?.ice_breakers) talkingPoints.push(...report.conversation.ice_breakers);
      if (talkingPoints.length === 0) talkingPoints.push("Address key pain points", "Demonstrate value proposition");

      const objections = report.conversation?.topics_to_avoid || ["price-sensitivity", "implementation-timeline"];
      const product = report.professional?.skills?.[0] || "Product/Service";

      setScenario({
        customer: {
          name: customerName,
          company: companyName,
          role: jobTitle,
          product: product,
          aiFindings: report.executive_summary || "AI analysis completed.",
        },
        insights: insights.slice(0, 6),
        playbook: {
          talkingPoints: talkingPoints.slice(0, 5),
          objections: objections.slice(0, 4),
        },
      });

    } catch (error) {
      console.error("Error mapping scenario:", error);
      throw error;
    }
  };

  const loadAIPracticeScenario = () => {
    setScenario(MOCK_AI_PRACTICE_SCENARIO); 
  };

  // Countdown timer
  useEffect(() => {
    if (!scenarioReady || isCallActive) return;

    if (timeLeft <= 0) {
      handleStartCall();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, scenarioReady, isCallActive]);

  const handleAddTime = () => {
    setTimeLeft((prev) => prev + 30);
  };

  // 3. START CALL (Modified for Instant Start)
  const handleStartCall = async () => {
    try {
      if (isCallActive && sessionId) return;

      const token = authToken || localStorage.getItem("auth_token") || "";
      if (!token) {
        setError("Authentication lost. Please reload.");
        return;
      }

      // CHECK: Do we have the preloaded Persona? If not, wait up to 10s then generate.
      let finalPersonaId = preloadedPersonaIdRef.current ?? preloadedPersonaId;

      if (mode === "lead" && leadId) {
        if (!finalPersonaId) {
          setIsPersonaGenerating(true);
          const deadline = Date.now() + 10000;
          while (!preloadedPersonaIdRef.current && Date.now() < deadline) {
            await new Promise((r) => setTimeout(r, 300));
          }
          finalPersonaId = preloadedPersonaIdRef.current ?? null;
          if (!finalPersonaId) {
            try {
              const persona = await generatePersonaFromLead(leadId, { token, useScoutingReport: true, llmProvider: "gemini" });
              finalPersonaId = String(persona.id);
              preloadedPersonaIdRef.current = finalPersonaId;
              setPreloadedPersonaId(finalPersonaId);
            } catch (e) {
              console.error("Critical error generating persona:", e);
              setError("Failed to generate persona for this lead.");
              setIsPersonaGenerating(false);
              return;
            }
          }
          setIsPersonaGenerating(false);
        }
      } else {
         // AI Practice Mode
         // Note: Implementing AI Practice persona generation logic here if needed
         throw new Error("AI Practice mode setup incomplete"); 
      }

      // Create Session
      const sessionData: CreateTrainingSessionInput = {
        user_id: "", 
        persona_id: finalPersonaId,
        session_type: "voice", 
        lead_id: mode === "lead" ? leadId || undefined : undefined,
      };
      
      const session = await createTrainingSession(sessionData, { token });
      setSessionId(session.id);
      setIsCallActive(true);

    } catch (err: any) {
      console.error("Error starting call:", err);
      setError(err.message || "Failed to start training session");
    }
  };

  const handleCloseCall = async (endedSessionId?: string) => {
    const sid = endedSessionId ?? sessionId;
    setIsCallActive(false);
    if (sid) {
      router.push(`/training/${sid}/results?mode=${mode}`);
    } else {
      router.push("/training");
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-center max-w-md bg-white rounded-2xl p-8 shadow-lg border border-gray-200">
          <div className="text-red-500 text-5xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Error Loading Scenario</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          <button onClick={() => router.back()} className="px-6 py-3 bg-primary text-white rounded-xl hover:bg-primary-hover">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600" />
      </div>
    }>
    <div className="min-h-screen bg-muted text-gray-900">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 py-4 px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="text-gray-500 hover:text-gray-700 transition-colors">← Back</button>
            <div>
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-primary"></div>
                <span className="text-primary font-semibold text-sm uppercase tracking-wide">PREPARATION PHASE</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">Practice Call Setup</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-sm font-bold text-white">✓</div>
              <span className="text-xs font-medium text-gray-700">Prep</span>
            </div>
            <div className="w-8 h-[2px] bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-500">2</div>
              <span className="text-xs text-gray-400">Call</span>
            </div>
            <div className="w-8 h-[2px] bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-500">3</div>
              <span className="text-xs text-gray-400">Results</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-8 py-8">
        {/* Timer Section */}
        <div className="mb-6 text-right">
          <div className="inline-flex items-center gap-3 bg-white px-6 py-3 rounded-xl border border-gray-200 shadow-sm">
            <span className="text-gray-600 text-sm">Time remaining to prepare</span>
            <span className="text-3xl font-bold text-primary">
              {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
            </span>
            <button onClick={handleAddTime} className="ml-2 px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">
              + 30s
            </button>
          </div>
        </div>

        {/* Three Column Layout */}
        <div className="grid grid-cols-3 gap-6 mb-6">
          {!scenarioReady ? (
            <div className="col-span-3 bg-white rounded-2xl p-8 border border-gray-200 shadow-sm flex items-center justify-center gap-3">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
              <p className="text-gray-600 font-medium">Loading scenario...</p>
            </div>
          ) : (
            <>
          {/* Column 1: Customer Overview */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">CUSTOMER OVERVIEW</h2>
            <div className="space-y-4">
              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">Name</label>
                <p className="text-gray-900 font-semibold">{scenario.customer.name}</p>
              </div>
              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">Company</label>
                <p className="text-gray-900 font-semibold">{scenario.customer.company}</p>
              </div>
              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">Role</label>
                <p className="text-gray-900 font-semibold">{scenario.customer.role}</p>
              </div>
              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">Product Interest</label>
                <p className="text-gray-900 font-semibold">{scenario.customer.product}</p>
              </div>
              <div className="pt-4 mt-4 border-t border-gray-200">
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-2">AI Findings</label>
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                  <p className="text-sm text-gray-700 leading-relaxed">{scenario.customer.aiFindings}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Research Insights */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">RESEARCH INSIGHTS</h2>
            <ul className="space-y-3">
              {scenario.insights.map((insight, index) => (
                <li key={index} className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 flex-shrink-0"></div>
                  <p className="text-gray-700 text-sm leading-relaxed">{insight}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Playbook Highlights */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">PLAYBOOK HIGHLIGHTS</h2>
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold text-primary uppercase tracking-wide mb-3">Key Talking Points</h3>
                <ul className="space-y-2">
                  {scenario.playbook.talkingPoints.map((point, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="text-primary mt-0.5 font-bold">•</span>
                      <p className="text-gray-700 text-sm leading-relaxed">{point}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">Expected Objections</h3>
                <div className="flex flex-wrap gap-2">
                  {scenario.playbook.objections.map((objection, index) => (
                    <span key={index} className="px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium border border-primary/20">
                      {objection.replace(/-/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
            </>
          )}
        </div>

        {/* Headphones note - before start */}
        <div className="text-center mb-4 max-w-lg mx-auto">
          <p className="text-sm text-gray-600 flex items-center justify-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-100 text-gray-600" aria-hidden>🎧</span>
            For the cleanest result with no acoustic echo, use headphones so the mic doesn&apos;t hear the bot from the room.
          </p>
        </div>

        {/* Start Button */}
        <div className="text-center">
          <button
            onClick={handleStartCall}
            disabled={!scenarioReady || isPersonaGenerating}
            className="px-10 py-3.5 bg-primary hover:bg-primary-hover text-white font-bold rounded-xl text-base transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-soft flex items-center justify-center gap-2 mx-auto"
          >
            {isPersonaGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin"></div>
                FINALIZING PERSONA...
              </>
            ) : (
              "START PRACTICE CALL →"
            )}
          </button>
        </div>
      </div>

      {/* Call Loading Modal */}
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