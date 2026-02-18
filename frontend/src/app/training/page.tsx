'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PlaygroundView } from '@/features/playground/components';
import {
  Upload,
  Layers,
  ScanSearch,
  Gauge,
  ChevronRight,
  Users,
} from 'lucide-react';

type Tab = 'playground' | 'lead';

export default function TrainingHubPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('playground');

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">

          {/* Header */}
          <div className="mb-2">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Training
            </h1>
            <p className="text-muted-foreground mt-1">
              Pick a scenario and jump into a call
            </p>
          </div>

          {/* Tab toggle */}
          <div className="bg-muted p-1 rounded-full inline-flex items-center">
            <button
              onClick={() => setActiveTab('playground')}
              className={`px-5 py-2 rounded-full text-xs font-bold transition-all duration-150 ${
                activeTab === 'playground'
                  ? 'bg-card text-foreground shadow-card border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Playground
            </button>
            <button
              onClick={() => setActiveTab('lead')}
              className={`px-5 py-2 rounded-full text-xs font-bold transition-all duration-150 ${
                activeTab === 'lead'
                  ? 'bg-card text-foreground shadow-card border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Train on a Lead
            </button>
          </div>

          {/* Tab content */}
          {activeTab === 'playground' ? (
            <PlaygroundView />
          ) : (
            <div className="bg-card rounded-2xl border border-border shadow-card p-6 max-w-lg">
              <div className="flex items-start justify-between mb-3">
                <h2 className="text-lg font-bold text-foreground">Train on a Lead</h2>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide bg-primary/10 text-primary border border-primary/20">
                  REAL LEADS
                </span>
              </div>

              <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                Import real leads via CSV or CRM integrations and practice with actual customer data
              </p>

              <div className="space-y-2 mb-6">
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
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
