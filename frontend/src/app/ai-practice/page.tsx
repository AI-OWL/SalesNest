'use client';

import { useState , Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { invalidateTrainingDashboard } from '@/features/training/dashboardQuery';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Loader2,
  Check,
} from 'lucide-react';

export default function AIPracticePage() {
  const router = useRouter();
  const { getToken } = useAuthStore();
  
  // Form state
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [productType, setProductType] = useState('');
  const [email, setEmail] = useState('');

  // Advanced options
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedPersonality, setSelectedPersonality] = useState('');
  const [selectedObjections, setSelectedObjections] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState('Auto');

  // Research 
  const [isResearching, setIsResearching] = useState(false);
  const [researchProgress, setResearchProgress] = useState(0);
  const [researchMessage, setResearchMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const objectionOptions = [
    'Not the right time',
    'Already using competitor',
    'Price too high',
    'Need to think about it',
    'Need to consult team',
    'Budget constraints',
    'ROI uncertainty',
    'Implementation concerns',
  ];

  /** DISC-aligned presets (stored on the lead; voice persona still comes from research / API) */
  const personalityOptions = [
    { id: 'persona1', name: 'Analytical (C)', description: 'Detail-oriented, skeptical of vague claims' },
    { id: 'persona2', name: 'Expressive (I)', description: 'Relationship-focused, energetic' },
    { id: 'persona3', name: 'Amiable (S)', description: 'Steady, harmony-seeking, needs reassurance' },
    { id: 'persona4', name: 'Driver (D)', description: 'Direct, time-boxed, results-first' },
  ];

  const handleObjectionToggle = (objection: string) => {
    setSelectedObjections(prev =>
      prev.includes(objection)
        ? prev.filter(o => o !== objection)
        : [...prev, objection]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName || !companyName || !productType) {
      setError('Please fill in all required fields');
      return;
    }

    try {
      setIsResearching(true);
      setResearchProgress(0);
      setResearchMessage('Creating lead profile...');

      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      const nameParts = customerName.trim().split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || nameParts[0];

      const leadPayload = {
        first_name: firstName,
        last_name: lastName,
        company_name: companyName,
        job_title: jobTitle || null,
        email: email || null,
        linkedin_url: linkedinUrl || null,
        source: 'ai_practice', 
      };

      const leadResponse = await fetch(`${apiUrl}/api/intelligence/leads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(leadPayload),
      });

      if (!leadResponse.ok) {
        const errorData = await leadResponse.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Failed to create lead');
      }

      const lead = await leadResponse.json();
      setResearchProgress(20);
      
      try {
        await fetch(`${apiUrl}/api/intelligence/leads/${lead.id}/research`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        });
      } catch (e) {
        console.warn(' Research error:', e);
      }

      setResearchProgress(40);
      await new Promise(r => setTimeout(r, 1500));
      
      setResearchProgress(60);
      await new Promise(r => setTimeout(r, 1500));
      
      setResearchProgress(75);
      // Query params match FastAPI; use_scouting_report=false because research runs async
      // and may not be ready yet — persona still uses lead fields + LLM analysis.
      const personaUrl = new URL(`${apiUrl}/api/personas/from-lead/${lead.id}`);
      personaUrl.searchParams.set('use_scouting_report', 'false');
      personaUrl.searchParams.set('llm_provider', 'openai');

      const personaResponse = await fetch(personaUrl.toString(), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!personaResponse.ok) {
        const errText = await personaResponse.text();
        let detail = 'Failed to generate persona';
        try {
          const errBody = JSON.parse(errText) as { detail?: unknown };
          if (typeof errBody?.detail === 'string') detail = errBody.detail;
          else if (errBody?.detail != null) detail = JSON.stringify(errBody.detail);
        } catch {
          if (errText) detail = errText.slice(0, 300);
        }
        throw new Error(detail);
      }
      const persona = await personaResponse.json();
      
      setResearchProgress(90);
      const userId = useAuthStore.getState().user?.id;
      if (!userId) throw new Error('User ID not found');
      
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
          lead_id: lead.id,
          metadata: { flow: 'ai_practice' },
        }),
      });

      if (!sessionResponse.ok) throw new Error('Failed to create training session');
      const session = await sessionResponse.json();
      const sessionId = session.id || session.session_id;
      void invalidateTrainingDashboard();

      setResearchProgress(100);

      const formData = {
        leadId: lead.id,
        sessionId: sessionId,
        customerName,
        companyName,
        jobTitle,
        linkedinUrl,
        productType,
        selectedPersonality,
        selectedObjections,
        difficulty,
        timestamp: new Date().toISOString(),
      };

      sessionStorage.setItem('aiPracticeFormData', JSON.stringify(formData));

      setTimeout(() => {
        router.push(`/ai-practice/preparation?leadId=${lead.id}&sessionId=${sessionId}`);
      }, 1000);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start AI practice');
      setIsResearching(false);
    }
  };

  const isFormValid = customerName && companyName && productType;

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    }>
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-y-auto px-8 py-8">
          <div className="max-w-6xl mx-auto">
            
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/training')}
                className="rounded-full w-12 h-12 bg-primary hover:bg-primary-hover text-white"
                disabled={isResearching}
              >
                <ArrowLeft className="w-6 h-6" />
              </Button>

              <div className="flex-1 min-w-0">
                <h1 className="text-3xl font-bold text-primary tracking-wide">
                  AI PRACTICE
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Research your customer and start training
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Prefer ready-made preset buyer scenarios?{' '}
                  <button
                    type="button"
                    className="font-semibold text-primary hover:underline"
                    onClick={() => router.push('/training/playground')}
                  >
                    Open preset scenarios
                  </button>
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-3 gap-8">
                
                {/* Left Column */}
                <div className="col-span-2 space-y-6">
                  <div className="bg-card rounded-[24px] p-8 border border-primary">
                    <h2 className="text-lg font-bold text-foreground mb-6 uppercase">
                      Scenario Configuration
                    </h2>

                    <div className="space-y-4 mb-6">
                        <p className="text-primary font-semibold text-sm">Customer Information</p>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="customerName" className="text-xs font-semibold text-muted-foreground mb-2 block">Customer Name *</Label>
                                <Input
                                    id="customerName"
                                    placeholder="e.g., Sarah Johnson"
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    className="h-12 rounded-xl bg-muted border-border"
                                    disabled={isResearching}
                                    required
                                />
                            </div>
                            <div>
                                <Label htmlFor="companyName" className="text-xs font-semibold text-muted-foreground mb-2 block">Company Name *</Label>
                                <Input
                                    id="companyName"
                                    placeholder="e.g., TechCorp Inc."
                                    value={companyName}
                                    onChange={(e) => setCompanyName(e.target.value)}
                                    className="h-12 rounded-xl bg-muted border-border"
                                    disabled={isResearching}
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <Label htmlFor="jobTitle" className="text-xs font-semibold text-muted-foreground mb-2 block">Job Title / Role</Label>
                            <Input
                                id="jobTitle"
                                placeholder="e.g., Sales Representative"
                                value={jobTitle}
                                onChange={(e) => setJobTitle(e.target.value)}
                                className="h-12 rounded-xl bg-muted border-border"
                                disabled={isResearching}
                            />
                        </div>

                        <div>
                            <Label htmlFor="linkedinUrl" className="text-xs font-semibold text-muted-foreground mb-2 block">Linkedin URL</Label>
                            <Input
                                id="linkedinUrl"
                                placeholder="www.linkedin.com/in/..."
                                value={linkedinUrl}
                                onChange={(e) => setLinkedinUrl(e.target.value)}
                                className="h-12 rounded-xl bg-muted border-border"
                                disabled={isResearching}
                            />
                        </div>

                        <div>
                            <Label htmlFor="productType" className="text-xs font-semibold text-muted-foreground mb-2 block">Product Type *</Label>
                            <Select value={productType} onValueChange={setProductType} disabled={isResearching}>
                                <SelectTrigger className="h-12 rounded-xl bg-muted border-border">
                                    <SelectValue placeholder="Select product type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="SaaS">SaaS</SelectItem>
                                    <SelectItem value="Consulting">Consulting</SelectItem>
                                    <SelectItem value="Hardware">Hardware</SelectItem>
                                    <SelectItem value="Enterprise">Enterprise Software</SelectItem>
                                    <SelectItem value="Other">Other</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Advanced Options Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className="flex items-center gap-2 text-primary font-semibold text-sm mb-4"
                      disabled={isResearching}
                    >
                      <div className={`w-10 h-6 rounded-full transition-colors relative ${showAdvanced ? 'bg-primary' : 'bg-border-strong'}`}>
                        <div className={`w-4 h-4 bg-card rounded-full absolute top-1 transition-transform ${showAdvanced ? 'left-5' : 'left-1'}`} />
                      </div>
                      Advanced Options
                      <ChevronDown className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
                    </button>

                    {showAdvanced && (
                      <div className="space-y-6 pt-4 border-t border-border">
                        <div>
                          <Label className="text-sm font-semibold text-foreground mb-3 block">Personality Type</Label>
                          <div className="grid grid-cols-2 gap-3">
                            {personalityOptions.map((persona) => (
                              <button
                                key={persona.id}
                                type="button"
                                onClick={() => setSelectedPersonality(persona.id)}
                                className={`p-4 rounded-xl border-2 text-left transition-all ${
                                  selectedPersonality === persona.id ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary'
                                }`}
                              >
                                <p className="font-semibold text-sm">{persona.name}</p>
                                <p className="text-xs text-muted-foreground">{persona.description}</p>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-semibold text-foreground mb-3 block">Expected Objections</Label>
                          <div className="grid grid-cols-2 gap-2">
                            {objectionOptions.map((objection) => (
                              <button
                                key={objection}
                                type="button"
                                onClick={() => handleObjectionToggle(objection)}
                                className={`px-4 py-2 rounded-full text-xs font-medium transition-all ${
                                  selectedObjections.includes(objection) ? 'bg-primary/20 text-primary border border-primary' : 'bg-card text-foreground border border-border'
                                }`}
                              >
                                {objection}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-semibold text-foreground mb-3 block">Difficulty Level</Label>
                          <div className="flex gap-2">
                            {['Auto', 'Beginner', 'Intermediate', 'Advanced', 'Expert'].map((level) => (
                              <button
                                key={level}
                                type="button"
                                onClick={() => setDifficulty(level)}
                                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                                  difficulty === level ? 'bg-primary text-white' : 'bg-muted text-muted-foreground hover:bg-muted'
                                }`}
                              >
                                {level}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Submit Button */}
                  <div className="flex justify-center">
                    <button
                        type="submit"
                        disabled={!isFormValid || isResearching}
                        className={`h-16 px-12 rounded-full font-bold text-lg flex items-center justify-center gap-2 transition-all shadow-lg ${
                            isFormValid ? 'bg-primary text-white hover:bg-primary-hover' : 'bg-muted text-muted-foreground cursor-not-allowed'
                        }`}
                    >
                        START AI PRACTICE
                        <ChevronRight className="w-6 h-6" />
                    </button>
                  </div>
                </div>

                {/* Right Column Summary */}
                <div className="col-span-1">
                  <div className="bg-card rounded-[24px] p-6 border border-primary sticky top-8">
                    <h3 className="text-md font-bold text-foreground mb-6 uppercase">Configuration Summary</h3>
                    <div className="space-y-4">
                      <div className="bg-muted p-4 rounded-xl">
                        <p className="text-muted-foreground text-[10px] font-bold uppercase mb-1">Difficulty</p>
                        <p className="font-semibold text-foreground">{difficulty}</p>
                      </div>
                      
                      {customerName && (
                        <div>
                            <p className="text-muted-foreground text-[10px] font-bold uppercase mb-1">Target</p>
                            <p className="text-sm font-medium">{customerName} @ {companyName}</p>
                        </div>
                      )}

                      {productType && (
                        <div>
                            <p className="text-muted-foreground text-[10px] font-bold uppercase mb-1">Product</p>
                            <p className="text-sm font-medium">{productType}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* LOADING OVERLAY - MATCHES SECOND IMAGE */}
        {isResearching && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
            <div className="bg-card rounded-[24px] p-12 w-full max-w-lg shadow-2xl flex flex-col items-center text-center animate-in fade-in zoom-in duration-300">
              
              {/* Circular Gradient Loader */}
              <div className="relative mb-8">
                <div className="w-24 h-24 rounded-full border-4 border-border border-t-primary animate-spin" />
              </div>

              <h3 className="text-2xl font-bold text-primary mb-2 uppercase tracking-wide">
                Generating Scenario
              </h3>
              <p className="text-muted-foreground text-sm mb-10">
                AI is creating your personalized training session...
              </p>

              {/* Status Checklist */}
              <div className="w-full max-w-xs space-y-4 text-left">
                {[
                  { label: 'Analyzing customer profile', done: researchProgress > 20 },
                  { label: 'Generating research insights', done: researchProgress > 50 },
                  { label: 'Preparing objection scenarios', done: researchProgress > 80 },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className={`flex items-center justify-center transition-all duration-500 ${item.done ? 'text-primary' : 'text-muted-foreground'}`}>
                      <Check className={`w-5 h-5 stroke-[3] ${item.done ? 'opacity-100' : 'opacity-0'}`} />
                      {!item.done && <div className="absolute w-4 h-4 rounded-full border-2 border-current" />}
                    </div>
                    <span className={`text-sm font-semibold transition-colors duration-500 ${item.done ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </AppShell>
    </ProtectedRoute>
    </Suspense>
  );
}