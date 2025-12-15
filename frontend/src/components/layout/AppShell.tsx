"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Navbar } from "./Navbar"

interface AppShellProps {
  children: React.ReactNode
  showNavbar?: boolean
  className?: string
}

export function AppShell({
  children,
  showNavbar = true,
  className,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-background">
      {showNavbar && <Navbar />}
      <main className={cn("", className)}>
        {children}
      </main>
    </div>
  )
}
