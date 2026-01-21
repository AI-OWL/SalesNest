"use client";

import * as React from "react";
import { AppShell } from "@/components/layout";
import { AdminSidebar } from "./AdminSidebar";
import { cn } from "@/lib/utils";

export function AdminShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AppShell>
      <div className={cn("min-h-screen bg-gradient-surface", className)}>
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="lg:w-72 shrink-0">
              <AdminSidebar />
            </div>
            <div className="flex-1 min-w-0">{children}</div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

