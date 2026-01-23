'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  ChevronRight,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { CallLoadingModal } from '@/features/leads/components/CallLoadingModal';
import { useAuthStore } from '@/store/authStore';

interface ScenarioData {
  customer: {
    name: string;
    company: string;
    role: string;
    product: string;
  };
  insights: string[];
  playbook: {
    talkingPoints: string[];
    objections: string[];
  };
  aiFindings: string;
}

export default function AIPracticePreparationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getToken } = useAuthStore();
  
  const [timeRemaining, setTimeRemaining] = useState(60);
  const [isCallActive, setIsCallActive] = useState(false);
  const [scenario, setScenario] = useState<ScenarioData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const hasAutoStarted = useRef(false);
  const sessionIdRef = useRef<string | null>(null); // Ref for immediate access

  // Get leadId and sessionId from URL (both created during form submission)
  const leadId = searchParams.get('leadId');
  const urlSessionId = searchParams.get('sessionId');

  // Fetch scenario data from backend using the created lead
  useEffect(() => {
    const fetchScenarioData = async () => {
      if (!leadId) {
        setError('No lead ID provided');
        setIsLoading(false);
        return;
      }

      // Set sessionId from URL if provided (created during form submission)
      if (urlSessionId) {
        setSessionId(urlSessionId);
        sessionIdRef.current = urlSessionId; // Store in ref too
        sessionStorage.setItem('currentSessionId', urlSessionId);
        console.log('✅ Using pre-created session:', urlSessionId);
      }

      setIsLoading(true);
      setError(null);

      try {
        const token = await getToken();
        setAuthToken(token); // Store token for modal
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        // Fetch the lead we just created
        const leadResponse = await fetch(`${apiUrl}/api/intelligence/leads/${leadId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (!leadResponse.ok) {
          throw new Error('Failed to fetch lead');
        }

        const lead = await leadResponse.json();
        console.log('✅ Lead fetched:', lead);

        // Fetch the scouting report (AI research from the form)
        const reportResponse = await fetch(`${apiUrl}/api/intelligence/leads/${leadId}/report`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        let report = null;
        if (reportResponse.ok) {
          report = await reportResponse.json();
          console.log('✅ Scouting report fetched:', report);
        } else {
          console.warn('⚠️ No scouting report yet - research may still be running');
        }

        // Get the form data from sessionStorage (what you filled in)
        const formData = sessionStorage.getItem('aiPracticeFormData');
        const practiceData = formData ? JSON.parse(formData) : null;

        // Build scenario from: form data + lead + AI research report
        const scenarioData: ScenarioData = {
          customer: {
            name: practiceData?.customerName || `${lead.first_name} ${lead.last_name}`,
            company: practiceData?.companyName || lead.company_name || 'Unknown Company',
            role: practiceData?.jobTitle || lead.job_title || 'Decision Maker',
            product: practiceData?.productType || 'Software Solution',
          },
          insights: buildInsights(lead, report, practiceData),
          playbook: buildPlaybook(lead, report, practiceData),
          aiFindings: report?.executive_summary || 
            `AI is analyzing ${practiceData?.customerName || lead.first_name} at ${practiceData?.companyName || lead.company_name}. Research ${report ? 'complete' : 'in progress'}...`,
        };

        setScenario(scenarioData);
      } catch (err) {
        console.error('Failed to fetch scenario data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load scenario');
      } finally {
        setIsLoading(false);
      }
    };

    fetchScenarioData();
  }, [leadId, getToken]);

  // Build insights from AI research report + form data
  const buildInsights = (lead: any, report: any, practiceData: any): string[] => {
    const insights: string[] = [];

    if (report) {
      // Use AI-generated insights from research
      if (report.professional?.current_role) {
        insights.push(`Role: ${report.professional.current_role} with ${report.professional.years_experience || 'several'} years experience`);
      }

      if (report.personality?.communication_style) {
        insights.push(`Communication style: ${report.personality.communication_style}`);
      }

      if (report.personality?.decision_making_style) {
        insights.push(`Decision-making: ${report.personality.decision_making_style}`);
      }

      if (report.conversation?.pain_points && report.conversation.pain_points.length > 0) {
        insights.push(...report.conversation.pain_points.slice(0, 2));
      }

      if (report.professional?.skills && report.professional.skills.length > 0) {
        insights.push(`Key skills: ${report.professional.skills.slice(0, 3).join(', ')}`);
      }
    } else {
      // Fallback to form data if research not complete
      if (practiceData?.linkedinUrl) {
        insights.push(`LinkedIn: ${practiceData.linkedinUrl}`);
      }
      
      if (practiceData?.selectedPersonality) {
        insights.push(`Personality type: ${practiceData.selectedPersonality}`);
      }

      if (practiceData?.difficulty) {
        insights.push(`Difficulty level: ${practiceData.difficulty}`);
      }

      insights.push(`Company: ${practiceData?.companyName || lead.company_name}`);
      insights.push(`Evaluating ${practiceData?.productType || 'solutions'}`);
    }

    return insights.slice(0, 6);
  };

  // Build playbook from AI recommendations + form selections
  const buildPlaybook = (lead: any, report: any, practiceData: any) => {
    const talkingPoints: string[] = [];
    const objections: string[] = [];

    // Talking points from AI research
    if (report) {
      if (report.recommended_approach) {
        talkingPoints.push(report.recommended_approach);
      }

      if (report.communication_tips && report.communication_tips.length > 0) {
        talkingPoints.push(...report.communication_tips.slice(0, 3));
      }

      if (report.conversation?.ice_breakers && report.conversation.ice_breakers.length > 0) {
        talkingPoints.push(`Ice breaker: ${report.conversation.ice_breakers[0]}`);
      }
    }

    // Add product-specific talking point from form
    if (practiceData?.productType) {
      talkingPoints.unshift(`Lead with ${practiceData.productType} value proposition`);
    }

    // Fallback talking points
    if (talkingPoints.length === 0) {
      talkingPoints.push(
        'Build rapport and establish credibility',
        'Understand current situation and pain points',
        'Present solution aligned with their needs',
        'Share relevant case studies and examples'
      );
    }

    // Objections from form or defaults
    if (practiceData?.selectedObjections && practiceData.selectedObjections.length > 0) {
      objections.push(...practiceData.selectedObjections);
    } else {
      objections.push(
        'Not the right time',
        'Already using competitor',
        'Price too high',
        'Need to consult team',
        'Budget constraints'
      );
    }

    return {
      talkingPoints: talkingPoints.slice(0, 5),
      objections: objections.slice(0, 8),
    };
  };

  // Add 30 seconds to timer
  const handleAddTime = () => {
    setTimeRemaining((prev) => prev + 30);
    hasAutoStarted.current = false;
  };

  const handleStartCall = async () => {
    try {
      setError(null);

      // If session was already created (from form), just open the modal
      if (sessionIdRef.current) {
        console.log('✅ Using pre-created session, opening call modal...');
        setIsCallActive(true);
        hasAutoStarted.current = true;
        return;
      }

      // Fallback: Create session on the fly (shouldn't happen in normal flow)
      console.log('⚠️ No pre-created session, creating now...');
      
      const token = await getToken();
      setAuthToken(token);
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      // Generate persona
      const personaResponse = await fetch(`${apiUrl}/api/personas/from-lead/${leadId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          use_scouting_report: true,
          llm_provider: 'openai',
        }),
      });

      if (!personaResponse.ok) {
        throw new Error('Failed to generate persona');
      }

      const persona = await personaResponse.json();
      
      // Create session
      const userId = useAuthStore.getState().user?.id;
      if (!userId) {
        throw new Error('User ID not found');
      }
      
      const sessionResponse = await fetch(`${apiUrl}/api/training/sessions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: userId,
          persona_id: persona.id,
          session_type: 'voice',
          lead_id: leadId,
        }),
      });

      if (!sessionResponse.ok) {
        throw new Error('Failed to create training session');
      }

      const session = await sessionResponse.json();
      const newSessionId = session.id || session.session_id;
      
      setSessionId(newSessionId);
      sessionIdRef.current = newSessionId; // Store in ref
      sessionStorage.setItem('currentSessionId', newSessionId);

      setIsCallActive(true);
      hasAutoStarted.current = true;
      
    } catch (err) {
      console.error('❌ Error starting call:', err);
      setError(err instanceof Error ? err.message : 'Failed to start call');
      setIsCallActive(false);
      hasAutoStarted.current = false;
    }
  };

  const handleCloseCall = () => {
    setIsCallActive(false);
    hasAutoStarted.current = false;
    
    // Navigate to results page with session ID
    if (sessionId) {
      router.push(`/training/${sessionId}/results?mode=ai-practice`);
    } else {
      router.push('/training');
    }
  };

  // Countdown timer
  useEffect(() => {
    if (timeRemaining <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        const newTime = prev - 1;
        if (newTime === 0 && !hasAutoStarted.current) {
          setTimeout(() => {
            setIsCallActive(true);
            hasAutoStarted.current = true;
          }, 100);
        }
        return Math.max(0, newTime);
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeRemaining]);

  // Loading state
  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen bg-[#F6F0FF]">
            <div className="text-center">
              <Loader2 className="w-12 h-12 text-[#8B5CF6] animate-spin mx-auto mb-4" />
              <p className="text-[#8B5CF6] font-semibold">Loading AI-generated scenario...</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  // Error state
  if (error || !scenario) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen bg-[#F6F0FF]">
            <div className="text-center max-w-md">
              <div className="bg-white rounded-[24px] p-8 border border-red-300">
                <p className="text-red-600 font-semibold mb-4">
                  {error || 'Failed to load scenario'}
                </p>
                <Button
                  onClick={() => router.push('/training')}
                  className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
                >
                  Back to Training
                </Button>
              </div>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-y-auto px-8 py-8 bg-[#F6F0FF]">
          
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/training')}
                className="rounded-full w-12 h-12 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
              >
                <ArrowLeft className="w-6 h-6" />
              </Button>

              <div>
                <h1 className="text-3xl font-bold text-[#8B5CF6] tracking-wide">
                  AI PRACTICE - PREPARATION
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  Review AI-generated scenario before the call
                </p>
              </div>
            </div>

            {/* Timer */}
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs text-gray-500 mb-1">Time remaining to prepare</p>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleAddTime}
                    className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white px-4 py-2 h-auto rounded-full text-sm font-medium"
                  >
                    +30 seconds
                  </Button>
                </div>
              </div>
              <div className="w-20 h-20 rounded-full border-4 border-gray-200 flex items-center justify-center relative">
                <div 
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: timeRemaining > 0 
                      ? `conic-gradient(#8B5CF6 ${((60 - timeRemaining) / 60) * 360}deg, transparent 0)`
                      : '#8B5CF6',
                  }}
                />
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center z-10">
                  <span className="text-2xl font-bold text-[#8B5CF6]">
                    {timeRemaining}s
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center justify-center gap-8 mb-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center font-bold">
                ✓
              </div>
              <span className="font-semibold text-[#8B5CF6]">Prep</span>
            </div>

            <div className="h-px w-16 bg-[#8B5CF6]" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center font-bold">
                2
              </div>
              <span className="font-semibold text-[#8B5CF6]">Call</span>
            </div>

            <div className="h-px w-16 bg-gray-300" />

            <div className="flex items-center gap-2 opacity-40">
              <div className="w-8 h-8 rounded-full bg-gray-300 text-gray-600 flex items-center justify-center font-bold">
                3
              </div>
              <span className="font-medium text-gray-600">Results</span>
            </div>
          </div>

          {/* Main Content - 3 Columns */}
          <div className="grid grid-cols-3 gap-6 mb-8">
            
            {/* Column 1: Customer Overview */}
            <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6]">
              <h2 className="text-lg font-bold text-gray-900 mb-6">
                CUSTOMER OVERVIEW
              </h2>

              <div className="space-y-4">
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Name</p>
                  <p className="font-semibold text-gray-900">{scenario.customer.name}</p>
                </div>

                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Company</p>
                  <p className="font-semibold text-gray-900">{scenario.customer.company}</p>
                </div>

                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Role</p>
                  <p className="font-semibold text-gray-900">{scenario.customer.role}</p>
                </div>

                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 mb-1">Product</p>
                  <p className="font-semibold text-gray-900">{scenario.customer.product}</p>
                </div>

                <div className="bg-[#E0F2FE] rounded-xl p-4 mt-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="w-4 h-4 text-[#0284C7]" />
                    <h3 className="text-sm font-semibold text-[#0284C7]">AI Findings</h3>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {scenario.aiFindings}
                  </p>
                </div>
              </div>
            </div>

            {/* Column 2: Research Insights */}
            <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6]">
              <h2 className="text-lg font-bold text-gray-900 mb-6">
                RESEARCH INSIGHTS
              </h2>

              <div className="space-y-4">
                {scenario.insights.map((insight: string, index: number) => (
                  <div key={index} className="flex items-start gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] mt-2 flex-shrink-0" />
                    <p className="text-sm text-gray-700 leading-relaxed">
                      {insight}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 3: Playbook Highlights */}
            <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6]">
              <h2 className="text-lg font-bold text-gray-900 mb-6">
                PLAYBOOK HIGHLIGHTS
              </h2>

              <div className="mb-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">
                  Key Talking Points
                </h3>
                <ul className="space-y-2">
                  {scenario.playbook.talkingPoints.map((point: string, index: number) => (
                    <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                      <span className="text-[#8B5CF6] flex-shrink-0">•</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-3">
                  Expected Objections
                </h3>
                <div className="flex flex-wrap gap-2">
                  {scenario.playbook.objections.map((objection: string, index: number) => (
                    <Badge
                      key={index}
                      variant="outline"
                      className="border-[#8B5CF6] text-[#7C3AED] text-xs"
                    >
                      {objection}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Start Practice Call Button */}
          <div className="flex justify-center">
            <button
              onClick={handleStartCall}
              className="h-16 px-12 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold text-lg flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-lg shadow-purple-500/30"
            >
              START PRACTICE CALL
              <ChevronRight className="w-6 h-6" />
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
      </AppShell>
    </ProtectedRoute>
  );
}