'use client';

import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Clock,
  Trophy,
  Plug,
  Settings,
  Bell,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

const navItems = [
  {
    label: 'Dashboard',
    href: '/',
    icon: LayoutDashboard,
  },
  {
    label: 'Leads & Training',
    href: '/leads',
    icon: Users,
  },
  {
    label: 'Sessions',
    href: '/sessions',
    icon: Clock,
  },
  {
    label: 'Leaderboard',
    href: '/dashboard',
    icon: Trophy,
  },
  {
    label: 'CRM Integrations',
    href: '/integrations',
    icon: Plug,
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuthStore();

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'User';

  return (
    <aside
      className="
        fixed
        left-0
        top-0
        bottom-0
        w-[17rem]
        bg-neutral-900
        text-white
        flex
        flex-col
        shadow-xl
      "
    >
      {/* Logo */}
      <div className="px-6 py-8 text-2xl font-bold tracking-tight">
        SalesNest
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 space-y-1">
        {navItems.map((item) => {
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);

          return (
            <button
              key={item.href}
              onClick={() => router.push(item.href)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition',
                isActive
                  ? 'bg-gradient-to-r from-rose-600 to-rose-700 text-white shadow-md'
                  : 'text-neutral-300 hover:bg-neutral-800'
              )}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Bottom Section */}
      <div className="px-4 pb-6 space-y-2 border-t border-neutral-800 pt-4">
        <button
          onClick={() => router.push('/settings')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-neutral-300 hover:bg-neutral-800 transition"
        >
          <Settings className="w-5 h-5" />
          Settings
        </button>

        <button
          onClick={() => router.push('/notifications')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-neutral-300 hover:bg-neutral-800 transition"
        >
          <Bell className="w-5 h-5" />
          Notifications
        </button>

        {/* User */}
        <div className="mt-4 flex items-center gap-3 px-3 py-2">
          <div className="w-10 h-10 rounded-full bg-neutral-700 flex items-center justify-center text-sm font-bold">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{displayName}</p>
            <p className="text-xs text-neutral-400">Sales</p>
          </div>
          <button
            onClick={signOut}
            className="text-neutral-400 hover:text-white transition flex-shrink-0"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </aside>
  );
}