'use client';

import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  ArrowLeft, 
  Target, 
  Users, 
  Zap, 
  Calendar,
  Upload,
  Database,
  Sparkles,
  Gauge,
  ChevronRight,
} from 'lucide-react';

export default function TrainingHubPage() {
  const router = useRouter();

  const handleAIPractice = () => {
  console.log('🚀 AI Practice button clicked!');
  console.log('🎯 Navigating to: /ai-practice');
  router.push('/ai-practice');
  console.log('✅ router.push called');
};

  const handleTrainOnLead = () => {
    console.log('Train on Lead clicked! Going to /leads');
    router.push('/leads');
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full bg-white p-6 flex flex-col overflow-hidden">
          
          {/* Header */}
          <div className="flex items-center gap-3 mb-5 flex-shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/')}
              className="rounded-full w-10 h-10"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="text-2xl font-bold text-teal-700">CHOOSE YOUR TRAINING MODE</h1>
          </div>

          {/* Main Content - Fixed Heights */}
          <div className="flex-1 flex flex-col gap-5 min-h-0">
            
            {/* Top Card - Training Modes (Taller to fill space) */}
            <div className="h-[480px] bg-white rounded-2xl border-2 border-gray-200 p-6 shadow-sm flex-shrink-0">
              <div className="grid grid-cols-2 gap-6 h-full">
                
                {/* AI PRACTICE */}
                <div className="border-2 border-teal-600 rounded-2xl p-7 flex flex-col">
                  <div className="flex items-start justify-between mb-4">
                    <h2 className="text-xl font-bold text-gray-900">AI PRACTICE</h2>
                    <Badge className="bg-teal-600 hover:bg-teal-700 text-white text-xs px-3 py-1">
                      AI POWERED
                    </Badge>
                  </div>

                  <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                    Enter appointment details to generate an AI-powered research report and practice with customized scenarios
                  </p>

                  <div className="flex-1 mb-6">
                    <h3 className="text-teal-700 font-semibold text-sm mb-4">What you can configure:</h3>
                    
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 text-gray-700">
                        <Target className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Product type to practice selling</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Users className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Customer personality type</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Zap className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Specific objections to practice</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Calendar className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Practice with real appointment context</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleAIPractice}
                    className="w-full text-white rounded-full py-4 font-bold text-base flex items-center justify-center gap-2 transition-all hover:shadow-lg"
                    style={{
                      background: 'linear-gradient(180deg, #007F88 0%, #105C64 100%)',
                    }}
                  >
                    START AI PRACTICE
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* TRAIN ON A LEAD */}
                <div className="border-2 border-teal-600 rounded-2xl p-7 flex flex-col">
                  <div className="flex items-start justify-between mb-4">
                    <h2 className="text-xl font-bold text-gray-900">TRAIN ON A LEAD</h2>
                    <Badge className="bg-teal-600 hover:bg-teal-700 text-white text-xs px-3 py-1">
                      REAL LEADS
                    </Badge>
                  </div>

                  <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                    Import real leads via CSV or CRM integrations and practice with actual customer data
                  </p>

                  <div className="flex-1 mb-6">
                    <h3 className="text-teal-700 font-semibold text-sm mb-4">Import options:</h3>
                    
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 text-gray-700">
                        <Upload className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Upload CSV file with lead data</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Database className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Sync from CRM integrations</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Sparkles className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">AI-generated research for each lead</span>
                      </div>

                      <div className="flex items-center gap-3 text-gray-700">
                        <Gauge className="w-5 h-5 text-teal-600 flex-shrink-0" />
                        <span className="text-sm">Difficulty level selection</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleTrainOnLead}
                    className="w-full text-white rounded-full py-4 font-bold text-base flex items-center justify-center gap-2 transition-all hover:shadow-lg"
                    style={{
                      background: 'linear-gradient(180deg, #007F88 0%, #105C64 100%)',
                    }}
                  >
                    IMPORT LEADS
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

              </div>
            </div>

            {/* Bottom Card - Training Flow (Shorter) */}
            <div className="h-[200px] bg-white rounded-2xl border-2 border-gray-200 p-5 shadow-sm flex-shrink-0">
              <h2 className="text-xl font-bold text-teal-700 mb-4">TRAINING FLOW</h2>
              
              <div className="grid grid-cols-3 gap-4">
                
                {/* Step 1 */}
                <div className="bg-gradient-to-br from-cyan-50 to-teal-50 rounded-xl p-4 border border-teal-200">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 bg-teal-600 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      1
                    </div>
                    <h3 className="text-sm font-bold text-teal-700">60-SECOND PREP</h3>
                  </div>
                  <p className="text-gray-700 text-xs leading-relaxed">
                    Review lead overview, research insights, and playbook highlights before the call
                  </p>
                </div>

                {/* Step 2 */}
                <div className="bg-gradient-to-br from-cyan-50 to-teal-50 rounded-xl p-4 border border-teal-200">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 bg-teal-600 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      2
                    </div>
                    <h3 className="text-sm font-bold text-teal-700">VOICE CALL</h3>
                  </div>
                  <p className="text-gray-700 text-xs leading-relaxed">
                    Minimal, distraction-free interface with realistic high-pressure call simulation
                  </p>
                </div>

                {/* Step 3 */}
                <div className="bg-gradient-to-br from-cyan-50 to-teal-50 rounded-xl p-4 border border-teal-200">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 bg-teal-600 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      3
                    </div>
                    <h3 className="text-sm font-bold text-teal-700">POST-CALL REVIEW</h3>
                  </div>
                  <p className="text-gray-700 text-xs leading-relaxed">
                    Performance score, AI persona revealed, objection analysis, and coaching insights
                  </p>
                </div>

              </div>
            </div>

          </div>

        </div>
      </AppShell>
    </ProtectedRoute>
  );
}