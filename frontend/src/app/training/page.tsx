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
        <div className="flex-1 overflow-y-auto px-8 py-8">
          
          {/* Header */}
          <div className="flex items-center gap-4 mb-8">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/home')}
              className="rounded-full w-10 h-10 bg-card hover:bg-muted text-primary"
            >
              <ArrowLeft className="w-6 h-6" />
            </Button>

            <h1 className="text-2xl font-bold text-primary tracking-wide">
              CHOOSE YOUR TRAINING MODE
            </h1>
          </div>

          {/* Top Cards Grid - SWAPPED ORDER */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
            
            {/* ================= TRAIN ON A LEAD CARD (NOW LEFT/PRIMARY) ================= */}
            <div
              className="bg-card rounded-[24px] p-8 flex flex-col shadow-sm border border-primary"
            >
              <div className="flex items-start justify-between mb-4">
                <h2 className="text-2xl font-bold text-foreground">
                  TRAIN ON A LEAD
                </h2>

                <Badge
                  className="px-3 py-1 rounded-full text-[11px] font-bold tracking-wide bg-primary text-white border-none shadow-glow"
                >
                  REAL LEADS
                </Badge>
              </div>

              <p className="text-muted-foreground mb-8 text-[15px] leading-relaxed">
                Import real leads via CSV or CRM integrations and practice
                with actual customer data
              </p>

              <h3 className="text-sm font-bold text-primary mb-4">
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
                    className="flex items-center gap-4 px-4 py-3 rounded-full border border-border bg-card shadow-sm"
                  >
                    <div className="flex-shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center">
                      <Icon className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      {text}
                    </span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => router.push('/leads')}
                className="mt-auto w-full h-[64px] rounded-full text-white font-bold text-lg flex items-center justify-center gap-2 transition-transform hover:scale-[1.01] active:scale-[0.99] bg-gradient-primary shadow-glow"
              >
                TRAIN ON A LEAD
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            {/* ================= AI PRACTICE CARD (NOW RIGHT/SECONDARY) ================= */}
            <div
              className="bg-card rounded-[24px] p-8 flex flex-col shadow-sm border border-primary"
            >
              <div className="flex items-start justify-between mb-4">
                <h2 className="text-2xl font-bold text-foreground">
                  AI PRACTICE
                </h2>

                <Badge
                  className="px-3 py-1 rounded-full text-[11px] font-bold tracking-wide bg-card text-primary border border-primary shadow-none"
                >
                  AI POWERED
                </Badge>
              </div>

              <p className="text-muted-foreground mb-8 text-[15px] leading-relaxed">
                Enter appointment details to generate an AI-powered research
                report and practice with customized scenarios
              </p>

              <h3 className="text-sm font-bold text-primary mb-4">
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
                    className="flex items-center gap-4 px-4 py-3 rounded-full border border-border bg-card shadow-sm"
                  >
                    <div className="flex-shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center">
                      <Icon className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      {text}
                    </span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => router.push('/ai-practice')}
                className="mt-auto w-full h-[64px] rounded-full font-bold text-lg flex items-center justify-center gap-2 transition-transform hover:scale-[1.01] active:scale-[0.99] bg-card text-primary border-3 border-primary shadow-soft"
              >
                AI PRACTICE
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* ================= TRAINING FLOW ================= */}
          <div className="bg-card rounded-[24px] p-8 shadow-sm">
            <h2 className="text-xl font-bold text-primary mb-6 uppercase tracking-wide">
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
                  className="rounded-2xl p-6 bg-muted relative"
                >
                  {/* Step Number Badge */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-7 h-7 rounded-full bg-primary text-white text-sm font-bold flex items-center justify-center shadow-sm">
                      {item.step}
                    </div>
                    <h3 className="text-sm font-bold text-primary">
                      {item.title}
                    </h3>
                  </div>

                  {/* Icon in top-right corner */}
                  <div className="absolute top-6 right-6">
                    <item.Icon className="w-5 h-5 text-primary opacity-40" />
                  </div>

                  {/* Description */}
                  <p className="text-sm text-muted-foreground leading-relaxed">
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