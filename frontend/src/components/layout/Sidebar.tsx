'use client';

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
  BookOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import Image from 'next/image';

const navItems = [
  { label: 'Dashboard', href: '/home', icon: LayoutDashboard },
  { label: 'Training Hub', href: '/training', icon: Users },
  { label: 'Sessions', href: '/sessions', icon: ClipboardList },
  { label: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { label: 'CRM Integrations', href: '/settings/integrations', icon: Plug },
];

const hatchNavItems = [
  { label: 'Hatch Dashboard', href: '/hatch/admin', icon: GraduationCap },
  { label: 'Courses', href: '/hatch/admin/course', icon: BookOpen },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut, role } = useAuthStore();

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
        bg-white
        border-r border-gray-200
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
  <img
    src="/SalesNestlogo.svg"
    alt="SalesNest"
    className="w-full max-w-[220px] h-auto object-contain transition-transform duration-300 hover:scale-105"
  />
</div>

{/* Tightened Separator */}
<div className="px-6 mt-2 mb-6">
  <div className="h-[1px] w-full bg-purple-50" />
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
                  ? 'bg-primary text-white shadow-md shadow-soft'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <item.icon className={cn("w-5 h-5", isActive ? "text-white" : "text-gray-500")} />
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
                      ? 'bg-primary text-white shadow-md shadow-soft'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  )}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-white" : "text-gray-500")} />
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
              ? "bg-primary text-white shadow-md shadow-soft"
              : "text-gray-600 hover:bg-gray-50"
          )}
        >
          <Settings className={cn("w-5 h-5", pathname === '/setting' ? "text-white" : "text-gray-500")} />
          Setting
        </button>

        {/* Notifications - Highlighting logic included */}
        <button
          onClick={() => router.push('/notifications')}
          className={cn(
            "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors",
            pathname === '/notifications'
              ? "bg-primary text-white shadow-md shadow-soft"
              : "text-gray-600 hover:bg-gray-50"
          )}
        >
          <Bell className={cn("w-5 h-5", pathname === '/notifications' ? "text-white" : "text-gray-500")} />
          Notifications
        </button>

        <div className="pt-4 mt-2">
            {/* ================= USER PROFILE ================= */}
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-3 min-w-0">
                  {user?.user_metadata?.avatar_url ? (
                  <Image
                      src={user.user_metadata.avatar_url}
                      alt={displayName}
                      width={40}
                      height={40}
                      className="rounded-full border border-gray-100"
                  />
                  ) : (
                  <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center border border-gray-100 overflow-hidden">
                      <img
                          src="https://api.dicebear.com/7.x/avataaars/svg?seed=Nandini"
                          alt="Avatar"
                          className="w-full h-full object-cover"
                      />
                  </div>
                  )}

                  <div className="min-w-0 flex flex-col items-start">
                    <p className="text-sm font-bold text-gray-900 truncate">
                        {displayName}
                    </p>
                    <p className="text-xs text-gray-400 font-medium">
                        Sales
                    </p>
                  </div>
              </div>

              <button
                  onClick={signOut}
                  className="text-gray-400 hover:text-gray-700 transition p-2"
                  title="Logout"
              >
                  <LogOut className="w-5 h-5" />
              </button>
            </div>
        </div>
      </div>
    </aside>
  );
}
