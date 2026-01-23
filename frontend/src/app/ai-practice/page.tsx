'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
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

  // Research state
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

  const personalityOptions = [
    { id: 'persona1', name: 'Persona 1', description: 'Analytical' },
    { id: 'persona2', name: 'Persona 2', description: 'Expressive' },
    { id: 'persona3', name: 'Persona 3', description: 'Amiable' },
    { id: 'persona4', name: 'Persona 4', description: 'Driver' },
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

    // Validate required fields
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

      // Parse first/last name from customer name
      const nameParts = customerName.trim().split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || nameParts[0];

      // Step 1: Create lead
      const leadPayload = {
        first_name: firstName,
        last_name: lastName,
        company_name: companyName,
        job_title: jobTitle || null,
        email: email || null,
        linkedin_url: linkedinUrl || null,
        source: 'manual', // Valid enum value
      };

      console.log('📤 Creating lead with payload:', leadPayload);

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
        console.error('❌ Lead creation failed:', errorData);
        console.error('❌ Error detail:', JSON.stringify(errorData, null, 2));
        
        // Extract validation errors
        if (errorData.detail && Array.isArray(errorData.detail)) {
          const errors = errorData.detail.map((err: any) => 
            `${err.loc?.join('.') || 'field'}: ${err.msg}`
          ).join(', ');
          throw new Error(`Validation error: ${errors}`);
        }
        
        throw new Error(errorData.detail || errorData.message || 'Failed to create lead');
      }

      const lead = await leadResponse.json();
      console.log('✅ Lead created:', lead);

      setResearchProgress(20);
      setResearchMessage('Starting AI research...');

      // Step 2: Trigger research using POST
      try {
        const researchResponse = await fetch(`${apiUrl}/api/intelligence/leads/${lead.id}/research`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        });

        if (!researchResponse.ok) {
          console.warn('⚠️ Research failed:', researchResponse.status);
        } else {
          console.log('✅ Research started');
        }
      } catch (e) {
        console.warn('⚠️ Research error:', e);
      }

      setResearchProgress(40);
      setResearchMessage('Analyzing customer profile...');
      await new Promise(r => setTimeout(r, 1500));
      
      setResearchProgress(60);
      setResearchMessage('Generating research insights...');
      await new Promise(r => setTimeout(r, 1500));
      
      // Step 3: Generate persona from lead
      setResearchProgress(75);
      setResearchMessage('Creating AI persona...');
      
      const personaResponse = await fetch(`${apiUrl}/api/personas/from-lead/${lead.id}`, {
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
        console.error('❌ Persona generation failed');
        throw new Error('Failed to generate persona');
      }

      const persona = await personaResponse.json();
      console.log('✅ Persona generated:', persona.id);
      
      // Step 4: Create training session
      setResearchProgress(90);
      setResearchMessage('Preparing practice session...');
      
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
          lead_id: lead.id,
        }),
      });

      if (!sessionResponse.ok) {
        console.error('❌ Session creation failed');
        throw new Error('Failed to create training session');
      }

      const session = await sessionResponse.json();
      const sessionId = session.id || session.session_id;
      console.log('✅ Training session created:', sessionId);
      
      setResearchProgress(100);
      setResearchMessage('Scenario ready!');

      // Save data for preparation page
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

      // Navigate to preparation page with sessionId
      setTimeout(() => {
        router.push(`/ai-practice/preparation?leadId=${lead.id}&sessionId=${sessionId}`);
      }, 1000);

    } catch (err) {
      console.error('Error starting AI practice:', err);
      setError(err instanceof Error ? err.message : 'Failed to start AI practice');
      setIsResearching(false);
    }
  };

  const isFormValid = customerName && companyName && productType;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-y-auto px-8 py-8 bg-[#F6F0FF]">
          <div className="max-w-6xl mx-auto">
            
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/training')}
                className="rounded-full w-12 h-12 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
                disabled={isResearching}
              >
                <ArrowLeft className="w-6 h-6" />
              </Button>

              <div>
                <h1 className="text-3xl font-bold text-[#8B5CF6] tracking-wide">
                  AI PRACTICE
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  Research your customer and start training
                </p>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-3 gap-8">
                
                {/* Left Column: Form */}
                <div className="col-span-2 space-y-6">
                  <div className="bg-white rounded-[24px] p-8 border border-[#8B5CF6]">
                    <h2 className="text-lg font-bold text-gray-900 mb-6">
                      RESEARCH YOUR CUSTOMER
                    </h2>

                    {/* Required Fields */}
                    <div className="space-y-4 mb-6">
                      <div>
                        <Label htmlFor="customerName" className="text-sm font-semibold text-gray-700 mb-2 block">
                          Customer Name *
                        </Label>
                        <Input
                          id="customerName"
                          placeholder="e.g., Sarah Johnson"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="h-12 rounded-full bg-gray-50 border-gray-200"
                          disabled={isResearching}
                          required
                        />
                      </div>

                      <div>
                        <Label htmlFor="companyName" className="text-sm font-semibold text-gray-700 mb-2 block">
                          Company Name *
                        </Label>
                        <Input
                          id="companyName"
                          placeholder="e.g., TechCorp Inc."
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="h-12 rounded-full bg-gray-50 border-gray-200"
                          disabled={isResearching}
                          required
                        />
                      </div>

                      <div>
                        <Label htmlFor="productType" className="text-sm font-semibold text-gray-700 mb-2 block">
                          Product Type *
                        </Label>
                        <Select value={productType} onValueChange={setProductType} disabled={isResearching}>
                          <SelectTrigger className="h-12 rounded-full bg-gray-50 border-gray-200">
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

                    {/* Optional Fields */}
                    <div className="space-y-4 mb-6">
                      <div>
                        <Label htmlFor="email" className="text-sm font-semibold text-gray-700 mb-2 block">
                          Email
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          placeholder="e.g., sarah@techcorp.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="h-12 rounded-full bg-gray-50 border-gray-200"
                          disabled={isResearching}
                        />
                      </div>

                      <div>
                        <Label htmlFor="jobTitle" className="text-sm font-semibold text-gray-700 mb-2 block">
                          Job Title
                        </Label>
                        <Input
                          id="jobTitle"
                          placeholder="e.g., VP of Sales"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          className="h-12 rounded-full bg-gray-50 border-gray-200"
                          disabled={isResearching}
                        />
                      </div>

                      <div>
                        <Label htmlFor="linkedinUrl" className="text-sm font-semibold text-gray-700 mb-2 block">
                          LinkedIn URL
                        </Label>
                        <Input
                          id="linkedinUrl"
                          placeholder="https://linkedin.com/in/..."
                          value={linkedinUrl}
                          onChange={(e) => setLinkedinUrl(e.target.value)}
                          className="h-12 rounded-full bg-gray-50 border-gray-200"
                          disabled={isResearching}
                        />
                      </div>
                    </div>

                    {/* Advanced Options Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className="flex items-center gap-2 text-[#8B5CF6] font-semibold text-sm mb-4"
                      disabled={isResearching}
                    >
                      <div className={`w-10 h-6 rounded-full transition-colors ${showAdvanced ? 'bg-green-500' : 'bg-gray-300'}`}>
                        <div className={`w-4 h-4 bg-white rounded-full mt-1 transition-transform ${showAdvanced ? 'translate-x-5' : 'translate-x-1'}`} />
                      </div>
                      Advanced Options
                      <ChevronDown className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Advanced Options Content */}
                    {showAdvanced && (
                      <div className="space-y-6 pt-4 border-t border-gray-200">
                        {/* Personality */}
                        <div>
                          <Label className="text-sm font-semibold text-gray-700 mb-3 block">
                            Personality Type
                          </Label>
                          <div className="grid grid-cols-2 gap-3">
                            {personalityOptions.map((persona) => (
                              <button
                                key={persona.id}
                                type="button"
                                onClick={() => setSelectedPersonality(persona.id)}
                                disabled={isResearching}
                                className={`p-4 rounded-xl border-2 text-left transition-all ${
                                  selectedPersonality === persona.id
                                    ? 'border-[#8B5CF6] bg-[#F3E8FF]'
                                    : 'border-gray-200 bg-white hover:border-[#8B5CF6]'
                                } ${isResearching ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <p className="font-semibold text-sm">{persona.name}</p>
                                <p className="text-xs text-gray-500">{persona.description}</p>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Objections */}
                        <div>
                          <Label className="text-sm font-semibold text-gray-700 mb-3 block">
                            Expected Objections
                          </Label>
                          <div className="grid grid-cols-2 gap-2">
                            {objectionOptions.map((objection) => (
                              <button
                                key={objection}
                                type="button"
                                onClick={() => handleObjectionToggle(objection)}
                                disabled={isResearching}
                                className={`px-4 py-2 rounded-full text-xs font-medium transition-all ${
                                  selectedObjections.includes(objection)
                                    ? 'bg-[#E9D5FF] text-[#7C3AED] border-2 border-[#8B5CF6]'
                                    : 'bg-white text-gray-700 border-2 border-gray-200 hover:border-[#8B5CF6]'
                                } ${isResearching ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {objection}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Difficulty */}
                        <div>
                          <Label className="text-sm font-semibold text-gray-700 mb-3 block">
                            Difficulty Level
                          </Label>
                          <div className="flex gap-2">
                            {['Auto', 'Beginner', 'Intermediate', 'Advanced', 'Expert'].map((level) => (
                              <button
                                key={level}
                                type="button"
                                onClick={() => setDifficulty(level)}
                                disabled={isResearching}
                                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                                  difficulty === level
                                    ? 'bg-white text-gray-900 border-2 border-black'
                                    : 'bg-gray-100 text-gray-600 border-2 border-gray-200 hover:border-gray-400'
                                } ${isResearching ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {level}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Submit Button or Research Progress */}
                  <div className="flex justify-center">
                    {!isResearching ? (
                      <button
                        type="submit"
                        disabled={!isFormValid}
                        className={`h-16 px-12 rounded-full font-bold text-lg flex items-center justify-center gap-2 transition-all shadow-lg ${
                          isFormValid
                            ? 'bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white hover:scale-[1.02] active:scale-[0.98] shadow-purple-500/30'
                            : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        }`}
                      >
                        START AI PRACTICE
                        <ChevronRight className="w-6 h-6" />
                      </button>
                    ) : (
                      <div className="w-full max-w-md">
                        <div className="bg-white rounded-[24px] p-6 border-2 border-[#8B5CF6] shadow-lg">
                          <div className="flex items-center gap-3 mb-4">
                            <Loader2 className="w-6 h-6 text-[#8B5CF6] animate-spin" />
                            <h3 className="font-bold text-lg">Researching Customer...</h3>
                          </div>
                          
                          <p className="text-sm text-gray-600 mb-4">{researchMessage}</p>
                          
                          <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
                            <div
                              className="bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] h-3 rounded-full transition-all duration-500"
                              style={{ width: `${researchProgress}%` }}
                            />
                          </div>
                          
                          <p className="text-xs text-gray-500 text-right">{researchProgress}%</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Configuration Summary */}
                <div className="col-span-1">
                  <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6] sticky top-8">
                    <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#8B5CF6]" />
                      Configuration Summary
                    </h3>

                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-gray-500 text-xs mb-1">Customer</p>
                        <p className="font-semibold text-gray-900">{customerName || '-'}</p>
                      </div>

                      <div>
                        <p className="text-gray-500 text-xs mb-1">Company</p>
                        <p className="font-semibold text-gray-900">{companyName || '-'}</p>
                      </div>

                      <div>
                        <p className="text-gray-500 text-xs mb-1">Product</p>
                        <p className="font-semibold text-gray-900">{productType || '-'}</p>
                      </div>

                      {showAdvanced && (
                        <>
                          <div className="pt-3 border-t border-gray-200">
                            <p className="text-gray-500 text-xs mb-1">Personality</p>
                            <p className="font-semibold text-gray-900">
                              {selectedPersonality ? personalityOptions.find(p => p.id === selectedPersonality)?.name : 'Auto'}
                            </p>
                          </div>

                          <div>
                            <p className="text-gray-500 text-xs mb-1">Difficulty</p>
                            <p className="font-semibold text-gray-900">{difficulty}</p>
                          </div>

                          {selectedObjections.length > 0 && (
                            <div>
                              <p className="text-gray-500 text-xs mb-2">Objections ({selectedObjections.length})</p>
                              <div className="flex flex-wrap gap-1">
                                {selectedObjections.map((obj) => (
                                  <Badge
                                    key={obj}
                                    variant="outline"
                                    className="border-[#8B5CF6] text-[#7C3AED] text-[10px]"
                                  >
                                    {obj}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}