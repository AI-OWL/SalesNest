"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {CallLoadingModal} from "@/features/leads/components/CallLoadingModal";

// Import API functions - using actual paths from your project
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string>("");

  // Load scenario data based on mode
  useEffect(() => {
    const loadScenario = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Reset timer to 60 when loading new scenario
        setTimeLeft(60);

        if (mode === "lead" && leadId) {
          // Load data for "Train with Leads" mode
          await loadLeadScenario(leadId);
        } else if (mode === "ai-practice") {
          // Load data for "AI Practice" mode
          loadAIPracticeScenario();
        } else {
          setError("Invalid mode or missing leadId");
        }
      } catch (err: any) {
        console.error("Error loading scenario:", err);
        setError(err.message || "Failed to load scenario data");
      } finally {
        setLoading(false);
      }
    };

    loadScenario();
  }, [mode, leadId]);

  const loadLeadScenario = async (leadId: string) => {
    // Check for auth token - including Supabase format
    let token = localStorage.getItem("auth_token") ||
                localStorage.getItem("token") ||
                localStorage.getItem("accessToken") ||
                localStorage.getItem("jwt");
    
    // Check for Supabase auth token format (sb-*-auth-token)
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
      console.error("No auth token found in localStorage");
      console.log("Available localStorage keys:", Object.keys(localStorage));
      throw new Error("Authentication required. Please log in first.");
    }

    console.log("Using auth token (first 20 chars):", token.substring(0, 20) + "...");

    // Store token for WebSocket connection
    setAuthToken(token);

    // 🚀 OPTIMIZATION: Load ALL data in parallel instead of sequentially
    console.log("⚡ Starting parallel data fetch...");
    const startTime = performance.now();

    try {
      // Load lead and report in parallel (don't wait for one to finish before starting the other)
      const [lead, report] = await Promise.all([
        getLead(leadId, { token }).then(data => {
          console.log("✅ Lead loaded");
          return data;
        }),
        getScoutingReport(leadId, { token }).then(data => {
          console.log("✅ Report loaded");
          return data;
        })
      ]);

      const loadTime = performance.now() - startTime;
      console.log(`⏱️ Data loaded in ${loadTime.toFixed(0)}ms`);

      // Build scenario from lead and report
      const customerName = lead.full_name || `${lead.first_name || ""} ${lead.last_name || ""}`.trim() || "Customer";
      const companyName = lead.company_name || "Company";
      const jobTitle = lead.job_title || "Decision Maker";
      
      // Extract insights from report
      const insights: string[] = [];
      
      if (report.conversation?.pain_points && report.conversation.pain_points.length > 0) {
        insights.push(...report.conversation.pain_points);
      }
      
      if (report.conversation?.recent_news && report.conversation.recent_news.length > 0) {
        insights.push(...report.conversation.recent_news);
      }
      
      if (report.professional?.current_role) {
        insights.push(`Current Role: ${report.professional.current_role}`);
      }
      if (report.professional?.current_company) {
        insights.push(`Works at: ${report.professional.current_company}`);
      }
      if (report.professional?.years_experience) {
        insights.push(`${report.professional.years_experience} years of experience`);
      }
      
      if (report.personality?.communication_style) {
        insights.push(`Communication Style: ${report.personality.communication_style}`);
      }
      
      if (insights.length === 0) {
        insights.push(
          "Professional background analyzed",
          `Works at ${companyName}`,
          "Communication style assessed"
        );
      }
      
      // Extract talking points
      const talkingPoints: string[] = [];
      
      if (report.conversation?.ice_breakers && report.conversation.ice_breakers.length > 0) {
        talkingPoints.push(...report.conversation.ice_breakers);
      }
      
      if (report.conversation?.shared_interests && report.conversation.shared_interests.length > 0) {
        talkingPoints.push(
          ...report.conversation.shared_interests.map(i => `Common interest: ${i}`)
        );
      }
      
      if (report.communication_tips && report.communication_tips.length > 0) {
        talkingPoints.push(...report.communication_tips);
      }
      
      if (talkingPoints.length === 0) {
        talkingPoints.push(
          "Build rapport based on professional background",
          "Address key pain points",
          "Demonstrate value proposition",
          "Share relevant case studies"
        );
      }
      
      const objections = report.conversation?.topics_to_avoid && report.conversation.topics_to_avoid.length > 0
        ? report.conversation.topics_to_avoid
        : ["price-sensitivity", "implementation-timeline"];

      const product = report.professional?.skills?.[0] 
        || report.professional?.current_company 
        || "Product/Service";

      setScenario({
        customer: {
          name: customerName,
          company: companyName,
          role: jobTitle,
          product: product,
          aiFindings: report.executive_summary 
            || report.personality?.communication_style 
            || report.recommended_approach
            || "AI analysis completed successfully.",
        },
        insights: insights.slice(0, 6),
        playbook: {
          talkingPoints: talkingPoints.slice(0, 5),
          objections: objections.slice(0, 4),
        },
      });

    } catch (error) {
      console.error("Error loading scenario data:", error);
      throw error;
    }
  };

  const loadAIPracticeScenario = () => {
    // Try to load from sessionStorage
    const formDataStr = sessionStorage.getItem("aiPracticeFormData");
    if (formDataStr) {
      try {
        const formData = JSON.parse(formDataStr);
        
        // Build scenario from form data
        setScenario({
          customer: {
            name: formData.customerName || "Sarah Johnson",
            company: formData.companyName || "TechCorp Inc.",
            role: formData.jobTitle || "Decision Maker",
            product: formData.productType || "Product/Service",
            aiFindings: `Based on your input, ${formData.customerName || "the customer"} appears to be a ${formData.selectedPersonality || "balanced"} decision maker.`,
          },
          insights: [
            `LinkedIn: ${formData.linkedinUrl || "Not provided"}`,
            `Personality type: ${formData.selectedPersonality || "Balanced"}`,
            `Expected objections: ${formData.selectedObjections?.join(", ") || "None specified"}`,
            `Difficulty level: ${formData.difficulty || "Auto"}`,
          ],
          playbook: {
            talkingPoints: [
              `Lead with ${formData.productType || "product"} value proposition`,
              "Build rapport and establish credibility",
              "Address pain points directly",
              "Present clear ROI and benefits",
            ],
            objections: formData.selectedObjections || [
              "price-sensitivity",
              "implementation-timeline",
            ],
          },
        });
      } catch (err) {
        console.error("Error parsing form data:", err);
        // Fall back to mock data
        setScenario(MOCK_AI_PRACTICE_SCENARIO);
      }
    } else {
      // Use mock data if no form data
      setScenario(MOCK_AI_PRACTICE_SCENARIO);
    }
  };

  // Countdown timer
  useEffect(() => {
    // Don't run timer if loading or if call is already active
    if (loading || isCallActive) {
      return;
    }

    if (timeLeft <= 0) {
      handleStartCall();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, loading, isCallActive]);

  const handleAddTime = () => {
    setTimeLeft((prev) => prev + 30);
  };

  const handleStartCall = async () => {
    try {
      // Check for auth token - including Supabase format
      let token = localStorage.getItem("auth_token") ||
                  localStorage.getItem("token") ||
                  localStorage.getItem("accessToken") ||
                  localStorage.getItem("jwt");
      
      // Check for Supabase auth token format (sb-*-auth-token)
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
        console.error("No auth token found in localStorage");
        console.log("Available localStorage keys:", Object.keys(localStorage));
        setError("Authentication required. Please log in first.");
        return;
      }

      console.log("Using auth token for session creation");

      // Store token for WebSocket
      setAuthToken(token);

      // Step 1: Generate or get persona
      let personaId: string;
      
      if (mode === "lead" && leadId) {
        console.log("Generating persona from lead...");
        const persona: Persona = await generatePersonaFromLead(leadId, { 
          token,
          useScoutingReport: true,
          llmProvider: "openai"
        });
        console.log("Persona generated:", persona);
        
        // Ensure ID is a string
        personaId = String(persona.id);
      } else {
        // For AI practice, we need a persona - you might want to create one or use a default
        // For now, throw an error to remind implementation is needed
        throw new Error("AI Practice persona generation not yet implemented. Please use 'Train with Leads' mode.");
      }

      // Step 2: Create training session with CORRECT payload
      console.log("Creating training session...");
      
      const sessionData: CreateTrainingSessionInput = {
        user_id: "", // Will be overridden by backend
        persona_id: personaId,
        session_type: "voice", // REQUIRED!
        lead_id: mode === "lead" ? leadId || undefined : undefined,
      };
      
      console.log("Session creation payload:", sessionData);
      
      const session = await createTrainingSession(sessionData, { token });
      console.log("Training session created:", session);

      // Step 3: Store session ID and open call modal
      setSessionId(session.id);
      setIsCallActive(true);
    } catch (err: any) {
      console.error("Error starting call:", err);
      setError(err.message || "Failed to start training session");
    }
  };

  const handleCloseCall = async () => {
    console.log("👋 [Preparation] User ending call");
    
    try {
      // Stop the call modal (this should stop microphone)
      setIsCallActive(false);
      
      // Give a moment for the modal to cleanup
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Complete the session on backend if we have a sessionId
      if (sessionId) {
        const token = authToken || localStorage.getItem("auth_token");
        
        // Check for Supabase auth token format
        let finalToken = token;
        if (!finalToken) {
          const supabaseKey = Object.keys(localStorage).find(key => 
            key.startsWith('sb-') && key.endsWith('-auth-token')
          );
          if (supabaseKey) {
            const supabaseAuth = localStorage.getItem(supabaseKey);
            if (supabaseAuth) {
              try {
                const authData = JSON.parse(supabaseAuth);
                finalToken = authData.access_token || authData.token;
              } catch (e) {
                console.error("Failed to parse Supabase auth:", e);
              }
            }
          }
        }
        
        if (finalToken) {
          try {
            console.log("Completing training session:", sessionId);
            const response = await fetch(
              `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/training/sessions/${sessionId}/complete`,
              {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${finalToken}`,
                  'Content-Type': 'application/json',
                },
              }
            );
            
            if (!response.ok) {
              console.error("Failed to complete session:", response.status);
            } else {
              console.log("Session completed successfully");
            }
          } catch (err) {
            console.error("Error completing session:", err);
          }
        }
        
        // Navigate to results page
        router.push(`/training/${sessionId}/results?mode=${mode}`);
      } else {
        console.warn("No session ID available, returning to training");
        router.push("/training");
      }
    } catch (err) {
      console.error("Error in handleCloseCall:", err);
      router.push("/training");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F0FF] flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#8B5CF6]"></div>
          <p className="mt-4 text-gray-700 font-medium">Loading scenario...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F6F0FF] flex items-center justify-center">
        <div className="text-center max-w-md bg-white rounded-2xl p-8 shadow-lg border border-gray-200">
          <div className="text-red-500 text-5xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Error Loading Scenario</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.back()}
            className="px-6 py-3 bg-[#8B5CF6] text-white rounded-xl hover:bg-[#7C3AED] transition-colors font-medium"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F0FF] text-gray-900">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 py-4 px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              className="text-gray-500 hover:text-gray-700 transition-colors"
            >
              ← Back
            </button>
            <div>
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-[#8B5CF6]"></div>
                <span className="text-[#8B5CF6] font-semibold text-sm uppercase tracking-wide">PREPARATION PHASE</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">Practice Call Setup</p>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] flex items-center justify-center text-sm font-bold text-white">
                ✓
              </div>
              <span className="text-xs font-medium text-gray-700">Prep</span>
            </div>
            <div className="w-8 h-[2px] bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-500">
                2
              </div>
              <span className="text-xs text-gray-400">Call</span>
            </div>
            <div className="w-8 h-[2px] bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-500">
                3
              </div>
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
            <span className="text-3xl font-bold text-[#8B5CF6]">
              {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
            </span>
            <button
              onClick={handleAddTime}
              className="ml-2 px-3 py-1.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white rounded-lg text-sm font-medium transition-colors"
            >
              + 30s
            </button>
          </div>
        </div>

        {/* Three Column Layout */}
        <div className="grid grid-cols-3 gap-6 mb-6">
          {/* Column 1: Customer Overview */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">
              CUSTOMER OVERVIEW
            </h2>

            <div className="space-y-4">
              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">
                  Name
                </label>
                <p className="text-gray-900 font-semibold">{scenario.customer.name}</p>
              </div>

              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">
                  Company
                </label>
                <p className="text-gray-900 font-semibold">{scenario.customer.company}</p>
              </div>

              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">
                  Role
                </label>
                <p className="text-gray-900 font-semibold">{scenario.customer.role}</p>
              </div>

              <div>
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-1">
                  Product Interest
                </label>
                <p className="text-gray-900 font-semibold">{scenario.customer.product}</p>
              </div>

              <div className="pt-4 mt-4 border-t border-gray-200">
                <label className="text-gray-500 text-xs font-medium uppercase tracking-wide block mb-2">
                  AI Findings
                </label>
                <div className="bg-[#F9FAFB] rounded-lg p-4 border border-gray-100">
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {scenario.customer.aiFindings}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Research Insights */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">
              RESEARCH INSIGHTS
            </h2>

            <ul className="space-y-3">
              {scenario.insights.map((insight, index) => (
                <li key={index} className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] mt-2 flex-shrink-0"></div>
                  <p className="text-gray-700 text-sm leading-relaxed">{insight}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Playbook Highlights */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-sm font-bold mb-4 pb-3 border-b border-gray-200 uppercase tracking-wide text-gray-700">
              PLAYBOOK HIGHLIGHTS
            </h2>

            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold text-[#8B5CF6] uppercase tracking-wide mb-3">
                  Key Talking Points
                </h3>
                <ul className="space-y-2">
                  {scenario.playbook.talkingPoints.map((point, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="text-[#8B5CF6] mt-0.5 font-bold">•</span>
                      <p className="text-gray-700 text-sm leading-relaxed">{point}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">
                  Expected Objections
                </h3>
                <div className="flex flex-wrap gap-2">
                  {scenario.playbook.objections.map((objection, index) => (
                    <span
                      key={index}
                      className="px-3 py-1.5 bg-[#F3E8FF] text-[#7C3AED] rounded-lg text-xs font-medium border border-[#E9D5FF]"
                    >
                      {objection.replace(/-/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Start Button */}
        <div className="text-center">
          <button
            onClick={handleStartCall}
            disabled={loading}
            className="px-10 py-3.5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-bold rounded-xl text-base transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-purple-200"
          >
            START PRACTICE CALL →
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
  );
}