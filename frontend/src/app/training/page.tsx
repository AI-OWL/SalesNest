'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PlaygroundView } from '@/features/playground/components';
import {
  ArrowLeft,
  Target,
  Brain,
  Zap,
  Upload,
  Layers,
  ScanSearch,
  Gauge,
  ChevronRight,
  Users,
  FileText,
  Mic,
  BarChart3,
} from 'lucide-react';

type Mode = null | 'playground';

export default function TrainingHubPage() {
  const router = useRouter();
  const [selectedMode, setSelectedMode] = useState<Mode>(null);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">

          {selectedMode === 'playground' ? (
            <>
              {/* Playground header with back */}
              <div className="mb-2">
                <button
                  onClick={() => setSelectedMode(null)}
                  className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Training
                </button>
                <h1 className="text-2xl font-bold text-foreground tracking-tight">
                  AI Practice
                </h1>
                <p className="text-muted-foreground mt-1">
                  Pick a scenario and jump into a call
                </p>
              </div>
              <PlaygroundView />
            </>
          ) : (
            <>
              {/* Header */}
              <div className="mb-2">
                <h1 className="text-2xl font-bold text-foreground tracking-tight">
                  Choose Your Training Mode
                </h1>
                <p className="text-muted-foreground mt-1">
                  Pick how you want to practice
                </p>
              </div>

              {/* Two-card selection */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Train on a Lead card */}
                <div className="bg-card rounded-2xl p-6 border border-border shadow-card flex flex-col">
                  <div className="flex items-start justify-between mb-3">
                    <h2 className="text-lg font-bold text-foreground">Train on a Lead</h2>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide bg-primary/10 text-primary border border-primary/20">
                      REAL LEADS
                    </span>
                  </div>

                  <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                    Import real leads via CSV or CRM integrations and practice with actual customer data
                  </p>

                  <div className="space-y-2 mb-6 flex-1">
                    {[
                      { text: 'Upload CSV file with lead data', Icon: Upload },
                      { text: 'Sync from CRM integrations', Icon: Layers },
                      { text: 'AI-generated research for each lead', Icon: ScanSearch },
                      { text: 'Difficulty level selection', Icon: Gauge },
                    ].map(({ text, Icon }, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-foreground"
                      >
                        <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                          <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                        </div>
                        <span className="font-medium">{text}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={() => router.push('/leads')}
                    className="w-full bg-primary rounded-xl py-3.5 text-white font-bold text-sm flex items-center justify-center gap-2
                      shadow-btn-3d transition-all duration-100 hover:brightness-110
                      active:shadow-btn-3d-active active:translate-y-[3px]"
                  >
                    <Users className="w-4 h-4" />
                    Train on a Lead
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* AI Practice card */}
                <div className="bg-card rounded-2xl p-6 border border-border shadow-card flex flex-col">
                  <div className="flex items-start justify-between mb-3">
                    <h2 className="text-lg font-bold text-foreground">AI Practice</h2>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide bg-accent/10 text-accent border border-accent/20">
                      AI POWERED
                    </span>
                  </div>

                  <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                    Enter appointment details to generate an AI-powered research report and practice with customized scenarios
                  </p>

                  <div className="space-y-2 mb-6 flex-1">
                    {[
                      { text: 'Product type to practice selling', Icon: Target },
                      { text: 'Customer personality type', Icon: Brain },
                      { text: 'Specific objections to practice', Icon: Zap },
                      { text: 'Practice with real appointment context', Icon: Zap },
                    ].map(({ text, Icon }, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-foreground"
                      >
                        <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                          <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                        </div>
                        <span className="font-medium">{text}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={() => setSelectedMode('playground')}
                    className="w-full bg-primary rounded-xl py-3.5 text-white font-bold text-sm flex items-center justify-center gap-2
                      shadow-btn-3d transition-all duration-100 hover:brightness-110
                      active:shadow-btn-3d-active active:translate-y-[3px]"
                  >
                    AI Practice
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Training Flow */}
              <div className="bg-card rounded-2xl p-6 border border-border shadow-card">
                <h2 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide">
                  Training Flow
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      step: 1,
                      title: '60-Second Prep',
                      desc: 'Review lead overview, research insights, and playbook highlights before the call',
                      Icon: FileText,
                    },
                    {
                      step: 2,
                      title: 'Voice Call',
                      desc: 'Minimal, distraction-free interface with realistic high-pressure call simulation',
                      Icon: Mic,
                    },
                    {
                      step: 3,
                      title: 'Post-Call Review',
                      desc: 'Performance score, AI persona revealed, objection analysis, and coaching insights',
                      Icon: BarChart3,
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="rounded-xl p-5 bg-muted relative"
                    >
                      <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                          {item.step}
                        </div>
                        <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                          {item.title}
                        </h3>
                      </div>

                      <div className="absolute top-5 right-5">
                        <item.Icon className="w-4 h-4 text-muted-foreground opacity-40" />
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
