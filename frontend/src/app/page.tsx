'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Zap,
  ArrowRight,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  MessageSquare,
  BarChart3,
  Users,
  Shield,
} from 'lucide-react';

export default function LandingPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gradient-surface">
      {/* Navbar */}
      <nav className="container mx-auto px-4 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <span className="text-2xl font-bold text-foreground">SalesNest</span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => router.push('/auth/login')}>
            Log In
          </Button>
          <Button variant="gradient" onClick={() => router.push('/onboarding')}>
            Get Started Free
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 text-center">
        <div className="max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-surface rounded-full px-4 py-2 mb-6">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">AI-Powered Sales Training</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-bold mb-6">
            <span className="text-foreground">Master Sales with </span>
            <span className="text-gradient-primary">AI Practice</span>
          </h1>

          <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
            Train with realistic AI buyer personas, track your improvement, and
            level up your skills. Every conversation makes you a better closer.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              size="xl"
              variant="gradient"
              onClick={() => router.push('/onboarding')}
              className="group"
            >
              <Zap className="w-6 h-6 mr-2" />
              Get Started Free
              <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
            </Button>
            <Button
              size="xl"
              variant="outline"
              onClick={() => router.push('/auth/login')}
            >
              Log In
            </Button>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="container mx-auto px-4 pb-16">
        <div className="flex flex-wrap justify-center gap-12 max-w-3xl mx-auto">
          <div className="text-center">
            <p className="text-4xl font-bold text-gradient-primary">10K+</p>
            <p className="text-muted-foreground">Sessions completed</p>
          </div>
          <div className="text-center">
            <p className="text-4xl font-bold text-gradient-primary">500+</p>
            <p className="text-muted-foreground">Sales reps trained</p>
          </div>
          <div className="text-center">
            <p className="text-4xl font-bold text-gradient-primary">23%</p>
            <p className="text-muted-foreground">Avg improvement</p>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="container mx-auto px-4 pb-20">
        <h2 className="text-3xl font-bold text-center text-foreground mb-4">
          Everything You Need to Close More Deals
        </h2>
        <p className="text-center text-muted-foreground mb-12 max-w-2xl mx-auto">
          From solo reps to full sales teams, SalesNest adapts to how you learn.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          <Card variant="interactive">
            <CardHeader>
              <div className="w-14 h-14 bg-gradient-primary rounded-2xl flex items-center justify-center mb-4 shadow-glow">
                <MessageSquare className="w-7 h-7 text-white" />
              </div>
              <CardTitle className="text-xl">AI Voice Training</CardTitle>
              <CardDescription>
                Practice with realistic buyer personas in real-time conversations
              </CardDescription>
            </CardHeader>
          </Card>

          <Card variant="interactive">
            <CardHeader>
              <div className="w-14 h-14 bg-gradient-to-br from-primary to-accent rounded-2xl flex items-center justify-center mb-4 shadow-glow">
                <BarChart3 className="w-7 h-7 text-white" />
              </div>
              <CardTitle className="text-xl">Skill Heatmap</CardTitle>
              <CardDescription>
                See exactly where you're strong and where to improve
              </CardDescription>
            </CardHeader>
          </Card>

          <Card variant="interactive">
            <CardHeader>
              <div className="w-14 h-14 bg-gradient-success rounded-2xl flex items-center justify-center mb-4">
                <Trophy className="w-7 h-7 text-white" />
              </div>
              <CardTitle className="text-xl">Leaderboard</CardTitle>
              <CardDescription>
                Compete with teammates and track your ranking
              </CardDescription>
            </CardHeader>
          </Card>

          <Card variant="interactive">
            <CardHeader>
              <div className="w-14 h-14 bg-gradient-warm rounded-2xl flex items-center justify-center mb-4 shadow-glow-streak">
                <Users className="w-7 h-7 text-white" />
              </div>
              <CardTitle className="text-xl">Team Management</CardTitle>
              <CardDescription>
                Onboard new hires with structured learning programs
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* How It Works */}
      <section className="container mx-auto px-4 pb-20">
        <h2 className="text-3xl font-bold text-center text-foreground mb-12">
          How It Works
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 max-w-5xl mx-auto">
          {[
            { step: 1, title: 'Sign Up Free', desc: 'No credit card required. Get started in seconds.', color: 'bg-primary' },
            { step: 2, title: 'Choose a Persona', desc: 'Select from DISC-based buyer personalities.', color: 'bg-secondary' },
            { step: 3, title: 'Practice & Get Scored', desc: 'AI analyzes your performance in real-time.', color: 'bg-accent' },
            { step: 4, title: 'Level Up', desc: 'Earn XP, badges, and climb the leaderboard.', color: 'bg-success' },
          ].map((item, index) => (
            <div
              key={item.step}
              className="text-center animate-slide-up"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className={`w-16 h-16 ${item.color} text-white rounded-2xl flex items-center justify-center text-2xl font-bold mx-auto mb-4 shadow-elevated`}>
                {item.step}
              </div>
              <h3 className="font-bold text-lg mb-2 text-foreground">{item.title}</h3>
              <p className="text-muted-foreground text-sm">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 pb-20">
        <div className="max-w-4xl mx-auto bg-gradient-primary rounded-3xl p-12 text-center text-white shadow-glow">
          <h2 className="text-4xl font-bold mb-4">
            Ready to Level Up Your Sales?
          </h2>
          <p className="text-xl mb-8 opacity-90">
            Join hundreds of sales reps already improving with SalesNest.
          </p>

          <Button
            size="lg"
            onClick={() => router.push('/onboarding')}
            className="bg-white text-primary hover:bg-white/90 shadow-elevated"
          >
            <Zap className="w-5 h-5 mr-2" />
            Get Started Free
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 border-t border-border">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <span className="font-semibold">SalesNest</span>
          </div>
          <p>AI-powered sales training platform</p>
        </div>
      </footer>
    </div>
  );
}
