'use client';

/**
 * Persona Selection Page
 *
 * Quick-start interface - click persona card → immediate training
 * Gamified, fun design with persona cards
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Zap, TrendingUp, Shield, Brain, Sparkles, Target } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

interface Persona {
  id: string;
  name: string;
  industry: string;
  disc_type: string;
  role?: string;
  background?: string;
  company_type?: string;
}

// DISC type metadata
const discMetadata = {
  'D': {
    name: 'Dominant',
    color: 'bg-red-500',
    textColor: 'text-red-600',
    icon: Zap,
    description: 'Direct, results-focused, challenges aggressively',
  },
  'I': {
    name: 'Influential',
    color: 'bg-orange-500',
    textColor: 'text-orange-600',
    icon: Sparkles,
    description: 'Enthusiastic, social, loves storytelling',
  },
  'S': {
    name: 'Steady',
    color: 'bg-green-500',
    textColor: 'text-green-600',
    icon: Shield,
    description: 'Patient, risk-averse, needs reassurance',
  },
  'C': {
    name: 'Conscientious',
    color: 'bg-blue-500',
    textColor: 'text-blue-600',
    icon: Brain,
    description: 'Analytical, detail-oriented, needs data',
  },
};

export default function TrainingPage() {
  const router = useRouter();
  const { getToken, user } = useAuthStore();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);

  // Fetch personas on mount
  useEffect(() => {
    fetchPersonas();
  }, []);

  const fetchPersonas = async () => {
    try {
      const token = await getToken();
      console.log('Fetching personas with token:', token ? 'Token exists' : 'No token');

      const response = await fetch('http://localhost:8000/api/personas/', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      console.log('Response status:', response.status, response.ok);
      const data = await response.json();
      console.log('Personas data received:', data);
      console.log('Number of personas:', data?.length);

      setPersonas(data);
    } catch (error) {
      console.error('Failed to fetch personas:', error);
      // Mock data for development
      setPersonas([
        {
          id: '1',
          name: 'David Chen',
          industry: 'Enterprise SaaS',
          disc_type: 'D',
          role: 'VP of Operations',
          company_type: 'Fortune 500',
        },
        {
          id: '2',
          name: 'Isabelle Rodriguez',
          industry: 'Marketing',
          disc_type: 'I',
          role: 'Creative Director',
          company_type: 'Agency',
        },
        {
          id: '3',
          name: 'Sarah Mitchell',
          industry: 'Healthcare',
          disc_type: 'S',
          role: 'Operations Manager',
          company_type: 'Regional Hospital',
        },
        {
          id: '4',
          name: 'Charles Pemberton',
          industry: 'Financial Services',
          disc_type: 'C',
          role: 'CFO',
          company_type: 'Investment Firm',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Start training session
  const startTraining = async (personaId: string) => {
    try {
      const token = await getToken();

      if (!user) {
        alert('You must be logged in to start a training session');
        return;
      }

      console.log('Creating session for persona:', personaId, 'user:', user.id);

      const response = await fetch('http://localhost:8000/api/training/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          persona_id: personaId,
          user_id: user.id,
          session_type: 'voice'
        }),
      });

      console.log('Session creation response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Session creation failed:', errorData);
        throw new Error(`Failed to create session: ${JSON.stringify(errorData)}`);
      }

      const session = await response.json();
      console.log('Session created successfully:', session);

      // Navigate to training session
      router.push(`/training/${session.id}`);
    } catch (error) {
      console.error('Failed to create session:', error);
      alert(`Failed to create session: ${error}`);
    }
  };

  // Filter personas by DISC type
  const filteredPersonas = selectedFilter
    ? personas.filter(p => p.disc_type === selectedFilter)
    : personas;

  // Get initials
  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('');
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-700">Loading personas...</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 p-6">
        <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-gray-800 mb-4">
            Choose Your Challenge 🎯
          </h1>
          <p className="text-xl text-gray-600">
            Select a buyer persona and start practicing your pitch!
          </p>
        </div>

        {/* DISC Filter */}
        <div className="flex flex-wrap justify-center gap-3 mb-8">
          <Button
            variant={selectedFilter === null ? 'default' : 'outline'}
            onClick={() => setSelectedFilter(null)}
            size="lg"
          >
            All Personas
          </Button>
          {Object.entries(discMetadata).map(([type, meta]) => {
            const Icon = meta.icon;
            return (
              <Button
                key={type}
                variant={selectedFilter === type ? 'default' : 'outline'}
                onClick={() => setSelectedFilter(type)}
                className="gap-2"
                size="lg"
              >
                <Icon className="w-4 h-4" />
                {meta.name}
              </Button>
            );
          })}
        </div>

        {/* Persona Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPersonas.map((persona) => {
            const discMeta = discMetadata[persona.disc_type as keyof typeof discMetadata];
            const Icon = discMeta.icon;

            return (
              <Card
                key={persona.id}
                className="hover:shadow-2xl transition-all duration-300 cursor-pointer transform hover:scale-105 border-2 border-transparent hover:border-purple-300"
                onClick={() => startTraining(persona.id)}
              >
                <CardHeader>
                  <div className="flex items-start justify-between mb-4">
                    <Avatar className="w-16 h-16 border-2 border-white shadow-lg">
                      <AvatarFallback className={`text-xl font-bold ${discMeta.color} text-white`}>
                        {getInitials(persona.name)}
                      </AvatarFallback>
                    </Avatar>

                    <Badge className={`${discMeta.color} text-white gap-1`}>
                      <Icon className="w-3 h-3" />
                      {persona.disc_type} - {discMeta.name}
                    </Badge>
                  </div>

                  <CardTitle className="text-xl">{persona.name}</CardTitle>
                  <CardDescription className="text-sm">
                    {persona.role} • {persona.company_type}
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Target className="w-4 h-4" />
                      {persona.industry}
                    </div>

                    <p className="text-sm text-gray-600 italic">
                      {discMeta.description}
                    </p>

                    <Button
                      className="w-full mt-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                      size="lg"
                    >
                      <Zap className="w-4 h-4 mr-2" />
                      Start Training
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Empty state */}
        {filteredPersonas.length === 0 && (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">🔍</div>
            <h3 className="text-2xl font-bold text-gray-700 mb-2">No personas found</h3>
            <p className="text-gray-600">Try selecting a different filter</p>
          </div>
        )}

        {/* Footer tip */}
        <div className="mt-12 text-center">
          <div className="inline-block bg-white/70 rounded-lg p-6 max-w-2xl">
            <p className="text-sm text-gray-700">
              💡 <strong>Pro Tip:</strong> Start with an Influential (I) or Steady (S) persona
              to build confidence, then challenge yourself with Dominant (D) or Conscientious (C)
              buyers!
            </p>
          </div>
        </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
