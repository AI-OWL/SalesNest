'use client';

import * as React from 'react';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen bg-neutral-100 flex overflow-hidden">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content - no margins, just padding left for sidebar width */}
      <main className="flex-1 pl-[17rem] flex flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}