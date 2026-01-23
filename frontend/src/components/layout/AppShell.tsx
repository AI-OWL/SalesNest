'use client';

import * as React from 'react';
import { useEffect, useRef } from 'react';
import { Sidebar } from './Sidebar';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const { initialize, initialized } = useGamificationStore();
  
  // ✅ Prevent duplicate initialization in React StrictMode
  const initRef = useRef(false);

  useEffect(() => {
    if (!user || initialized || initRef.current) return;
    
    initRef.current = true;
    console.log('🎮 Initializing gamification store from AppShell');
    initialize();
  }, [user, initialized, initialize]);

  return (
    <div className="h-screen bg-neutral-100 flex overflow-hidden">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content */}
      <main className="flex-1 pl-[260px] flex flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}