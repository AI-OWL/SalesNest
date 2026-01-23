'use client';

import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  Target,
  Brain,
  Zap,
  Upload,
  Layers,
  Gauge,
  ChevronRight,
  ScanSearch,
  FileText,
  Mic,
  BarChart3,
} from 'lucide-react';

export default function TrainingHubPage() {
  const router = useRouter();

  return (
    <ProtectedRoute>
      <AppShell>
        {/* Scroll container - Matches the light purple background */}
        <div className="flex-1 overflow-y-auto px-8 py-8 bg-[#F6F0FF]">
          
          {/* Header */}
          <div className="flex items-center gap-4 mb-8">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/')}
              className="rounded-full w-10 h-10 bg-white hover:bg-gray-100 text-[#7C3AED]"
            >
              <ArrowLeft className="w-6 h-6" />
            </Button>

            <h1 className="text-2xl font-bold text-[#8B5CF6] tracking-wide">
              CHOOSE YOUR TRAINING MODE
            </h1>
          </div>

          {/* Top Cards Grid - SWAPPED ORDER */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
            
            {/* ================= TRAIN ON A LEAD CARD (NOW LEFT/PRIMARY) ================= */}
            <div
              className="bg-white rounded-[24px] p-8 flex flex-col shadow-sm"
              style={{ border: '1px solid #8B5CF6' }}
            >
              <div className="flex items-start justify-between mb-4">
                <h2 className="text-2xl font-bold text-gray-900">
                  TRAIN ON A LEAD
                </h2>

                <Badge
                  className="px-3 py-1 rounded-full text-[11px] font-bold tracking-wide"
                  style={{
                    backgroundColor: '#8B5CF6',
                    color: 'white',
                    border: 'none',
                    boxShadow: '0px 2px 8px rgba(139, 92, 246, 0.25)'
                  }}
                >
                  REAL LEADS
                </Badge>
              </div>

              <p className="text-gray-600 mb-8 text-[15px] leading-relaxed">
                Import real leads via CSV or CRM integrations and practice
                with actual customer data
              </p>

              <h3 className="text-sm font-bold text-[#8B5CF6] mb-4">
                Import options:
              </h3>

              <div className="space-y-3 mb-10 flex-1">
                {[
                  { text: 'Upload CSV file with lead data', Icon: Upload },
                  { text: 'Sync from CRM integrations', Icon: Layers },
                  { text: 'AI-generated research for each lead', Icon: ScanSearch },
                  { text: 'Difficulty level selection', Icon: Gauge },
                ].map(({ text, Icon }, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-4 px-4 py-3 rounded-full border border-gray-100 bg-white shadow-sm"
                  >
                    <div className="flex-shrink-0 w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-gray-400" />
                    </div>
                    <span className="text-sm font-medium text-gray-700">
                      {text}
                    </span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => router.push('/leads')}
                className="mt-auto w-full h-[64px] rounded-full text-white font-bold text-lg flex items-center justify-center gap-2 transition-transform hover:scale-[1.01] active:scale-[0.99]"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #6D28D9 100%)',
                  boxShadow: '0px 4px 12px rgba(124, 58, 237, 0.3)',
                }}
              >
                TRAIN ON A LEAD
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            {/* ================= AI PRACTICE CARD (NOW RIGHT/SECONDARY) ================= */}
            <div
              className="bg-white rounded-[24px] p-8 flex flex-col shadow-sm"
              style={{ border: '1px solid #8B5CF6' }}
            >
              <div className="flex items-start justify-between mb-4">
                <h2 className="text-2xl font-bold text-gray-900">
                  AI PRACTICE
                </h2>

                <Badge
                  className="px-3 py-1 rounded-full text-[11px] font-bold tracking-wide"
                  style={{
                    backgroundColor: 'white',
                    color: '#8B5CF6',
                    border: '1px solid #8B5CF6',
                    boxShadow: 'none'
                  }}
                >
                  AI POWERED
                </Badge>
              </div>

              <p className="text-gray-600 mb-8 text-[15px] leading-relaxed">
                Enter appointment details to generate an AI-powered research
                report and practice with customized scenarios
              </p>

              <h3 className="text-sm font-bold text-[#8B5CF6] mb-4">
                What you can configure:
              </h3>

              <div className="space-y-3 mb-10 flex-1">
                {[
                  { text: 'Product type to practice selling', Icon: Target },
                  { text: 'Customer personality type', Icon: Brain },
                  { text: 'Specific objections to practice', Icon: Zap },
                  { text: 'Practice with real appointment context', Icon: Zap },
                ].map(({ text, Icon }, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-4 px-4 py-3 rounded-full border border-gray-100 bg-white shadow-sm"
                  >
                    <div className="flex-shrink-0 w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-gray-400" />
                    </div>
                    <span className="text-sm font-medium text-gray-700">
                      {text}
                    </span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => router.push('/ai-practice')}
                className="mt-auto w-full h-[64px] rounded-full font-bold text-lg flex items-center justify-center gap-2 transition-transform hover:scale-[1.01] active:scale-[0.99]"
                style={{
                  background: 'white',
                  color: '#7C3AED',
                  border: '3px solid #7C3AED',
                  boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.05)',
                }}
              >
                AI PRACTICE
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* ================= TRAINING FLOW ================= */}
          <div className="bg-white rounded-[24px] p-8 shadow-sm">
            <h2 className="text-xl font-bold text-[#8B5CF6] mb-6 uppercase tracking-wide">
              Training Flow
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: 1,
                  title: '60-SECOND PREP',
                  desc: 'Review lead overview, research insights, and playbook highlights before the call',
                  Icon: FileText,
                },
                {
                  step: 2,
                  title: 'VOICE CALL',
                  desc: 'Minimal, distraction-free interface with realistic high-pressure call simulation',
                  Icon: Mic,
                },
                {
                  step: 3,
                  title: 'POST-CALL REVIEW',
                  desc: 'Performance score, AI persona revealed, objection analysis, and coaching insights',
                  Icon: BarChart3,
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl p-6 bg-[#F5F3FF] relative"
                >
                  {/* Step Number Badge */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-7 h-7 rounded-full bg-[#8B5CF6] text-white text-sm font-bold flex items-center justify-center shadow-sm">
                      {item.step}
                    </div>
                    <h3 className="text-sm font-bold text-[#7C3AED]">
                      {item.title}
                    </h3>
                  </div>

                  {/* Icon in top-right corner */}
                  <div className="absolute top-6 right-6">
                    <item.Icon className="w-5 h-5 text-[#8B5CF6] opacity-40" />
                  </div>

                  {/* Description */}
                  <p className="text-sm text-gray-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}