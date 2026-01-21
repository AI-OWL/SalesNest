"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XPBar } from "@/components/gamification/XPBar"
import { StreakBadge } from "@/components/gamification/StreakBadge"
import { LevelBadge } from "@/components/gamification/LevelBadge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Home,
  Trophy,
  History,
  Users,
  LogOut,
  Menu,
  X,
  Zap,
  Settings,
  BarChart3,
  GraduationCap,
  Award,
  Flame,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useAuthStore } from "@/store/authStore"
import { useGamificationStore } from "@/store/gamificationStore"

import { Shield } from "lucide-react"
import type { UserRole } from "@/store/authStore"

const navItems: Array<{
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  roles: UserRole[]
}> = [
  { href: "/", label: "Home", icon: Home, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/dashboard", label: "Leaderboard", icon: Trophy, roles: ["superadmin", "admin", "manager"] },
  { href: "/heatmap", label: "Heatmap", icon: BarChart3, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/training", label: "Training", icon: GraduationCap, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/leads", label: "Leads", icon: Users, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/achievements", label: "Achievements", icon: Award, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/history", label: "History", icon: History, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/settings/integrations", label: "Integrations", icon: Settings, roles: ["superadmin", "admin", "manager", "salesrep"] },
  { href: "/admin", label: "Admin", icon: Shield, roles: ["superadmin", "admin"] },
]

export function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const { user, signOut, role } = useAuthStore()
  const { summary } = useGamificationStore()
  
  // Filter nav items based on user role
  const visibleNavItems = navItems.filter((item) => {
    if (!role) return false;
    return item.roles.includes(role);
  })

  const userXP = summary?.xp_in_level ?? 0
  const userMaxXP = summary?.xp_to_next ?? 100
  const userLevel = summary?.level ?? 1
  const userStreak = summary?.streak_current ?? 0

  const userInitials = user?.email
    ?.split("@")[0]
    .slice(0, 2)
    .toUpperCase() || "SN"

  

  
 const handleSignOut = async () => {
  console.log(' Sign out clicked');
  try {
    await signOut();
    // Don't do anything here - window.location.replace will handle redirect
  } catch (error) {
    console.error('Sign out error:', error);
    window.location.replace('/auth/login');
  }
};

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gradient-primary">SalesNest</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {visibleNavItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link key={item.href} href={item.href}>
                  <Button
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    className={cn(
                      "gap-2",
                      isActive && "bg-primary text-primary-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Button>
                </Link>
              )
            })}
          </nav>

          {/* Right side - Stats & Profile */}
          <div className="hidden md:flex items-center gap-3">
            {/* Streak - Always show, even if 0 */}
            <StreakBadge days={userStreak} size="sm" showLabel={false} />

            {/* Level - Always show */}
            <LevelBadge level={userLevel} size="sm" showLabel={false} />

            {/* XP Bar (compact) */}
            <div className="w-32">
              <XPBar
                currentXP={userXP}
                maxXP={userMaxXP}
                level={userLevel}
                showLabel={false}
                size="sm"
              />
            </div>

            {/* Profile dropdown */}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/profile')}
                className="h-8 w-8 p-0"
              >
                <Avatar className="h-8 w-8 border-2 border-primary cursor-pointer hover:border-primary/80 transition-colors">
                  <AvatarImage src="" />
                  <AvatarFallback className="bg-gradient-primary text-white text-xs font-semibold">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleSignOut}  
                className="text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Mobile menu button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-border animate-slide-up">
            {/* Stats row */}
            <div className="flex items-center justify-center gap-4 pb-4 mb-4 border-b border-border">
              <StreakBadge days={userStreak} size="sm" showLabel />
              <LevelBadge level={userLevel} size="sm" showLabel />
            </div>

            {/* XP Bar */}
            <div className="px-2 pb-4 mb-4 border-b border-border">
              <XPBar
                currentXP={userXP}
                maxXP={userMaxXP}
                level={userLevel}
                size="sm"
              />
            </div>

            {/* Nav links */}
            <nav className="flex flex-col gap-1">
              {visibleNavItems.map((item) => {
                const isActive = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Button
                      variant={isActive ? "default" : "ghost"}
                      className="w-full justify-start gap-3"
                    >
                      <item.icon className="h-5 w-5" />
                      {item.label}
                    </Button>
                  </Link>
                )
              })}
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={handleSignOut}  
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </Button>
            </nav>
          </div>
        )}
      </div>
    </header>
  )
}