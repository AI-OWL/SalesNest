'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  Trophy,
  Plug,
  Settings,
  Bell,
  LogOut,
  GraduationCap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';

const navItems = [
  { label: 'Dashboard', href: '/home', icon: LayoutDashboard },
  { label: 'Training Hub', href: '/training', icon: Users },
  { label: 'Sessions', href: '/sessions', icon: ClipboardList },
  { label: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { label: 'CRM Integrations', href: '/settings/integrations', icon: Plug },
];

const hatchNavItems = [
  { label: 'Hatch', href: '/hatch/admin', icon: GraduationCap },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut, role, profile } = useAuthStore();
  const [avatarError, setAvatarError] = useState(false);

  const avatarUrl = user?.user_metadata?.avatar_url;
  const showAvatar = avatarUrl && !avatarError;

  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Nandini Gadkol'; //

  const showHatchSection = role === 'owner' || role === 'admin';

  return (
    <aside
      className="
        fixed inset-y-0 left-0
        w-[260px]
        bg-card
        border-r border-border
        flex flex-col
        z-50
      "
    >

{/* Sidebar Header - Full Width & Low Padding */}
<div className="flex justify-center items-center w-full pt-4 pb-0 select-none">
  {/* - w-full: Allows the image to expand to the edges of the sidebar
    - max-w-[220px]: Prevents it from touching the actual side borders
    - h-auto: Keeps the height proportionate without adding extra vertical space
  */}
  <SalesNestLogo
    className="w-full max-w-[220px] h-auto transition-transform duration-300 hover:scale-105"
  />
</div>

{/* Tightened Separator */}
<div className="px-6 mt-2 mb-6">
  <div className="h-[1px] w-full bg-primary/5" />
</div>

      {/* ================= MAIN NAV ================= */}
      <nav className="px-4 mt-4 space-y-2 flex-1">
        {navItems.map((item) => {
          // Logic to ensure CRM Integrations stays active when in that sub-route
          const isActive = pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href));

          return (
            <button
              key={item.href}
              onClick={() => router.push(item.href)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                isActive
                  ? 'bg-foreground/[0.08] text-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className={cn("w-5 h-5", isActive ? "text-foreground" : "text-muted-foreground")} />
              {item.label}
            </button>
          );
        })}

        {/* ================= HATCH SECTION ================= */}
        {showHatchSection && (
          <>
            <div className="pt-4 pb-2">
              <p className="px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Hatch
              </p>
            </div>
            {hatchNavItems.map((item) => {
              const isActive = pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(item.href));

              return (
                <button
                  key={item.href}
                  onClick={() => router.push(item.href)}
                  className={cn(
                    'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                    isActive
                      ? 'bg-foreground/[0.08] text-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-foreground" : "text-muted-foreground")} />
                  {item.label}
                </button>
              );
            })}
          </>
        )}
      </nav>

      {/* ================= BOTTOM NAV ================= */}
      <div className="px-4 pb-8 space-y-2">

        {/* Setting - Highlighting logic included */}
        <button
          onClick={() => router.push('/setting')}
          className={cn(
            "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
            pathname === '/setting'
              ? "bg-foreground/[0.08] text-foreground"
              : "text-muted-foreground hover:bg-muted"
          )}
        >
          <Settings className={cn("w-5 h-5", pathname === '/setting' ? "text-foreground" : "text-muted-foreground")} />
          Setting
        </button>

        {/* Notifications - Highlighting logic included */}
        <button
          onClick={() => router.push('/notifications')}
          className={cn(
            "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
            pathname === '/notifications'
              ? "bg-foreground/[0.08] text-foreground"
              : "text-muted-foreground hover:bg-muted"
          )}
        >
          <Bell className={cn("w-5 h-5", pathname === '/notifications' ? "text-foreground" : "text-muted-foreground")} />
          Notifications
        </button>

        <div className="pt-4 mt-2">
            {/* ================= USER PROFILE ================= */}
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-3 min-w-0">
                  {showAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element -- external SSO avatars (Slack, Google) avoid next/image host config
                  <img
                      src={avatarUrl}
                      alt={displayName}
                      width={40}
                      height={40}
                      className="rounded-full border border-border w-10 h-10 object-cover"
                      onError={() => setAvatarError(true)}
                  />
                  ) : (
                  <div className="w-10 h-10 rounded-full bg-cyan-700 flex items-center justify-center border border-border text-white font-semibold text-sm">
                      {displayName
                        .split(' ')
                        .map((n: string) => n[0])
                        .join('')
                        .toUpperCase()
                        .slice(0, 2)}
                  </div>
                  )}

                  <div className="min-w-0 flex flex-col items-start">
                    <p className="text-sm font-bold text-foreground truncate">
                        {displayName}
                    </p>
                    <p className="text-xs text-muted-foreground font-medium">
                        {profile?.role ? String(profile.role).charAt(0).toUpperCase() + String(profile.role).slice(1) : role ? String(role).charAt(0).toUpperCase() + String(role).slice(1) : '—'}
                    </p>
                  </div>
              </div>

              <div className="flex items-center gap-1">
                <ThemeToggle />
                <button
                    onClick={() => signOut()}
                    className="text-muted-foreground hover:text-foreground transition p-2"
                    title="Logout"
                >
                    <LogOut className="w-5 h-5" />
                </button>
              </div>
            </div>
        </div>
      </div>
    </aside>
  );
}
