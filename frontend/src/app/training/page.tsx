'use client';

/**
 * Persona Selection Page
 *
 * Gamified interface - select a persona to start training
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Zap,
  Shield,
  Brain,
  Sparkles,
  Target,
  ArrowRight,
  Loader2,
  Search,
  Flame,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

interface Persona {
  id: string;
  name: string;
  industry: string;
  disc_type: string;
  role?: string;
  background?: string;
  company_type?: string;
}

// DISC type metadata with new brand colors
const discMetadata = {
  'D': {
    name: 'Dominant',
    color: 'bg-destructive',
    gradient: 'bg-gradient-to-br from-destructive to-secondary',
    textColor: 'text-destructive',
    badgeVariant: 'destructive' as const,
    icon: Zap,
    description: 'Direct, results-focused, challenges aggressively',
    difficulty: 'Hard',
    xpBonus: 75,
  },
  'I': {
    name: 'Influential',
    color: 'bg-secondary',
    gradient: 'bg-gradient-to-br from-secondary to-primary',
    textColor: 'text-secondary',
    badgeVariant: 'secondary' as const,
    icon: Sparkles,
    description: 'Enthusiastic, social, loves storytelling',
    difficulty: 'Medium',
    xpBonus: 50,
  },
  'S': {
    name: 'Steady',
    color: 'bg-success',
    gradient: 'bg-gradient-to-br from-success to-accent',
    textColor: 'text-success',
    badgeVariant: 'success' as const,
    icon: Shield,
    description: 'Patient, risk-averse, needs reassurance',
    difficulty: 'Easy',
    xpBonus: 40,
  },
  'C': {
    name: 'Conscientious',
    color: 'bg-accent',
    gradient: 'bg-gradient-to-br from-accent to-primary',
    textColor: 'text-accent',
    badgeVariant: 'accent' as const,
    icon: Brain,
    description: 'Analytical, detail-oriented, needs data',
    difficulty: 'Hard',
    xpBonus: 75,
  },
};

export default function TrainingPage() {
  const router = useRouter();
  const { getToken, user } = useAuthStore();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingSession, setStartingSession] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);

  // Fetch personas on mount
  useEffect(() => {
    fetchPersonas();
  }, []);

  const fetchPersonas = async () => {
    try {
      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const response = await fetch(`${apiUrl}/api/personas/`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      const data = await response.json();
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
      setStartingSession(personaId);
      const token = await getToken();

      if (!user) {
        alert('You must be logged in to start a training session');
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const response = await fetch(`${apiUrl}/api/training/sessions`, {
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

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Failed to create session: ${JSON.stringify(errorData)}`);
      }

      const session = await response.json();
      router.push(`/training/${session.id}`);
    } catch (error) {
      console.error('Failed to create session:', error);
      alert(`Failed to create session: ${error}`);
    } finally {
      setStartingSession(null);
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
        <AppShell>
          <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
            <div className="text-center">
              <div className="relative">
                <div className="w-16 h-16 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto mb-4" />
                <Zap className="w-6 h-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <p className="text-lg font-semibold text-foreground">Loading personas...</p>
              <p className="text-sm text-muted-foreground">Preparing your training partners</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          <div className="container mx-auto px-4 py-8">
            {/* Header */}
            <div className="text-center mb-10">
              <div className="inline-flex items-center gap-2 bg-surface rounded-full px-4 py-2 mb-4 animate-bounce-in">
                <Target className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Select Your Challenge</span>
              </div>

              <h1 className="text-4xl md:text-5xl font-bold mb-4">
                <span className="text-foreground">Choose Your </span>
                <span className="text-gradient-primary">Opponent</span>
              </h1>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                Each persona has unique traits and objections. Pick your challenge and earn XP!
              </p>
            </div>

            {/* DISC Filter */}
            <div className="flex flex-wrap justify-center gap-2 mb-10">
              <Button
                variant={selectedFilter === null ? 'gradient' : 'outline'}
                onClick={() => setSelectedFilter(null)}
                size="lg"
                className="rounded-full"
              >
                All Personas
              </Button>
              {Object.entries(discMetadata).map(([type, meta]) => {
                const Icon = meta.icon;
                const isSelected = selectedFilter === type;
                return (
                  <Button
                    key={type}
                    variant={isSelected ? 'default' : 'outline'}
                    onClick={() => setSelectedFilter(type)}
                    className={cn(
                      "gap-2 rounded-full",
                      isSelected && meta.color
                    )}
                    size="lg"
                  >
                    <Icon className="w-4 h-4" />
                    {meta.name}
                  </Button>
                );
              })}
            </div>

            {/* Persona Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
              {filteredPersonas.map((persona, index) => {
                const discMeta = discMetadata[persona.disc_type as keyof typeof discMetadata];
                const Icon = discMeta.icon;
                const isStarting = startingSession === persona.id;

                return (
                  <Card
                    key={persona.id}
                    variant="interactive"
                    className={cn(
                      "overflow-hidden animate-slide-up",
                      isStarting && "ring-2 ring-primary"
                    )}
                    style={{ animationDelay: `${index * 50}ms` }}
                    onClick={() => !isStarting && startTraining(persona.id)}
                  >
                    {/* Header gradient */}
                    <div className={cn("h-2", discMeta.gradient)} />

                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between mb-3">
                        <Avatar className={cn("w-14 h-14 border-2 border-background shadow-lg", discMeta.gradient)}>
                          <AvatarFallback className="text-lg font-bold text-white bg-transparent">
                            {getInitials(persona.name)}
                          </AvatarFallback>
                        </Avatar>

                        <div className="text-right">
                          <Badge variant={discMeta.badgeVariant} className="mb-1">
                            <Icon className="w-3 h-3 mr-1" />
                            {persona.disc_type}
                          </Badge>
                          <p className="text-xs text-muted-foreground">{discMeta.difficulty}</p>
                        </div>
                      </div>

                      <CardTitle className="text-lg">{persona.name}</CardTitle>
                      <CardDescription>
                        {persona.role} • {persona.company_type}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-0">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Target className="w-4 h-4 text-primary" />
                          {persona.industry}
                        </div>

                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {discMeta.description}
                        </p>

                        {/* XP Reward */}
                        <div className="flex items-center justify-between pt-2 border-t border-border">
                          <div className="flex items-center gap-1 text-sm">
                            <Flame className="w-4 h-4 text-streak" />
                            <span className="font-semibold text-foreground">+{discMeta.xpBonus} XP</span>
                          </div>
                          <ArrowRight className={cn(
                            "w-5 h-5 transition-transform",
                            isStarting ? "text-primary animate-pulse" : "text-muted-foreground"
                          )} />
                        </div>
                      </div>
                    </CardContent>

                    {/* Loading overlay */}
                    {isStarting && (
                      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center">
                        <div className="text-center">
                          <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-2" />
                          <p className="text-sm font-semibold text-foreground">Starting session...</p>
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>

            {/* Empty state */}
            {filteredPersonas.length === 0 && (
              <div className="text-center py-16">
                <div className="w-20 h-20 bg-surface rounded-full flex items-center justify-center mx-auto mb-4">
                  <Search className="w-10 h-10 text-muted-foreground" />
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-2">No personas found</h3>
                <p className="text-muted-foreground mb-4">Try selecting a different filter</p>
                <Button variant="outline" onClick={() => setSelectedFilter(null)}>
                  Show All Personas
                </Button>
              </div>
            )}

            {/* Footer tip */}
            <div className="mt-12 text-center">
              <Card className="inline-block max-w-2xl">
                <CardContent className="p-6">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <p className="font-semibold text-foreground mb-1">Pro Tip</p>
                      <p className="text-sm text-muted-foreground">
                        Start with <span className="text-success font-medium">Steady (S)</span> or{' '}
                        <span className="text-secondary font-medium">Influential (I)</span> personas to build confidence,
                        then challenge yourself with{' '}
                        <span className="text-destructive font-medium">Dominant (D)</span> or{' '}
                        <span className="text-accent font-medium">Conscientious (C)</span> buyers for bonus XP!
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
