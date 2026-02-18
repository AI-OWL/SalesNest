'use client';

import * as React from 'react';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content - Changed to allow scrolling */}
      <main className="flex-1 pl-[260px] overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
