'use client';

import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Sparkles, Construction, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
  const router = useRouter();

  return (
    <ProtectedRoute>
      <AppShell>
        {/* Main Container: 
            h-screen ensures it takes full height.
            w-full ensures it takes full width.
            flex items-center justify-center centers the child (the card) perfectly.
        */}
        <div className="flex flex-col items-center justify-center h-screen w-full bg-muted px-8">
          
          {/* Main "Coming Soon" Card */}
          <div className="max-w-md w-full bg-card rounded-[32px] p-12 border-2 border-primary shadow-2xl text-center relative overflow-hidden">
            
            {/* Background Accent Decorative Circle */}
            <div className="absolute -top-12 -right-12 w-32 h-32 bg-primary/10 rounded-full opacity-50" />
            
            <div className="relative z-10 flex flex-col items-center">
              {/* Icon Container */}
              <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mb-8 animate-bounce">
                <Construction className="w-10 h-10 text-primary" />
              </div>

              {/* Title */}
              <h1 className="text-3xl font-black text-foreground mb-4 uppercase tracking-tighter">
                Settings <span className="text-primary">Coming Soon</span>
              </h1>
              
              {/* Description */}
              <p className="text-muted-foreground text-sm leading-relaxed mb-10">
                We're currently building a powerful dashboard for you to manage your profile, 
                Hatch preferences, and account security. Stay tuned!
              </p>

              {/* Action Button */}
              <div className="w-full space-y-4">
                <Button 
                  onClick={() => router.push('/home')}
                  className="w-full h-14 bg-primary hover:bg-primary-hover text-white rounded-full font-bold uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-soft transition-all hover:scale-[1.02]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Dashboard
                </Button>
                
                {/* Brand Tagline */}
                <div className="flex items-center justify-center gap-2 text-primary text-[10px] font-black uppercase tracking-widest opacity-60">
                  <Sparkles className="w-3 h-3" />
                  SalesNest Hatch v2.0
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}