'use client';

import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Bell, Sparkles, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function NotificationsPage() {
  const router = useRouter();

  return (
    <ProtectedRoute>
      <AppShell>
        {/* Main centered container to fix background color issues */}
        <div className="flex flex-col items-center justify-center h-screen w-full bg-[#F6F0FF] px-8">
          
          {/* Main "Coming Soon" Card */}
          <div className="max-w-md w-full bg-white rounded-[32px] p-12 border-2 border-[#8B5CF6] shadow-2xl text-center relative overflow-hidden">
            
            {/* Decorative background accent */}
            <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-[#F3E8FF] rounded-full opacity-50" />
            
            <div className="relative z-10 flex flex-col items-center">
              {/* Animated Icon Container */}
              <div className="w-20 h-20 bg-[#F3E8FF] rounded-2xl flex items-center justify-center mb-8 animate-pulse">
                <Bell className="w-10 h-10 text-[#8B5CF6]" />
              </div>

              {/* Title */}
              <h1 className="text-3xl font-black text-gray-900 mb-4 uppercase tracking-tighter">
                Inbox <span className="text-[#8B5CF6]">Coming Soon</span>
              </h1>
              
              {/* Description */}
              <p className="text-gray-500 text-sm leading-relaxed mb-10">
                We're building a centralized hub for your achievement alerts, 
                streak reminders, and AI-generated performance insights.
              </p>

              {/* Navigation Button */}
              <div className="w-full space-y-4">
                <Button 
                  onClick={() => router.push('/')}
                  className="w-full h-14 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white rounded-full font-bold uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-purple-200 transition-all hover:scale-[1.02]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Dashboard
                </Button>
                
                {/* Brand Footnote */}
                <div className="flex items-center justify-center gap-2 text-[#8B5CF6] text-[10px] font-black uppercase tracking-widest opacity-60">
                  <Sparkles className="w-3 h-3" />
                  SalesNest AI v2.0
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}