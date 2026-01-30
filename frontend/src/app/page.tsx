'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { Zap, Target, TrendingUp, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function LandingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize } = useAuthStore();

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Authenticated user with completed onboarding → redirect to dashboard
  useEffect(() => {
    if (!initialized) return;
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace('/home');
    }
  }, [initialized, user, profile, router]);

  return (
    <div className="min-h-screen bg-gradient-surface flex flex-col">
      {/* Nav Bar */}
      <nav className="flex items-center justify-between px-8 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary">
            <Zap className="h-6 w-6 text-white" />
          </div>
          <span className="text-2xl font-bold text-foreground">SalesNest</span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/auth/login"
            className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Sign In
          </Link>
          <Button
            variant="gradient"
            onClick={() => router.push('/onboarding')}
          >
            Get Started
          </Button>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-16">
        <div className="max-w-3xl text-center mb-16">
          <h1 className="text-5xl md:text-6xl font-bold text-foreground mb-6">
            Level Up Your Sales Game
          </h1>
          <p className="text-xl text-muted-foreground mb-8">
            Train with AI, track progress, compete with your team.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Button
              variant="gradient"
              size="lg"
              onClick={() => router.push('/onboarding')}
            >
              Get Started
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => router.push('/auth/login')}
            >
              Sign In
            </Button>
          </div>
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full mb-16">
          {[
            {
              icon: Target,
              title: 'AI-Powered Practice',
              desc: 'Train with realistic buyer personas',
            },
            {
              icon: TrendingUp,
              title: 'Track Progress',
              desc: 'See your improvement over time',
            },
            {
              icon: Trophy,
              title: 'Compete & Win',
              desc: 'Climb the team leaderboard',
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="bg-card rounded-2xl p-6 shadow-soft border border-border text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 mx-auto mb-4">
                <feature.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground">{feature.desc}</p>
            </div>
          ))}
        </div>

        {/* Social Proof Stats */}
        <div className="flex gap-12">
          <div className="text-center">
            <p className="text-3xl font-bold text-foreground">10K+</p>
            <p className="text-sm text-muted-foreground">Sessions completed</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-foreground">500+</p>
            <p className="text-sm text-muted-foreground">Sales reps trained</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-foreground">23%</p>
            <p className="text-sm text-muted-foreground">Avg improvement</p>
          </div>
        </div>
      </div>
    </div>
  );
}
