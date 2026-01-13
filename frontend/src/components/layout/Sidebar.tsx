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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import Image from 'next/image';

const navItems = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Training Hub', href: '/training', icon: Users },
  { label: 'Sessions', href: '/sessions', icon: ClipboardList },
  { label: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { label: 'CRM Integrations', href: '/settings/integrations', icon: Plug },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuthStore();

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Catherine';

  return (
    <aside
      className="
        fixed inset-y-0 left-0
        w-[260px]
        bg-white
        border-r border-[#007F88]
        flex flex-col
      "
    >
      {/* ================= LOGO ================= */}
      <div className="px-6 py-5 flex items-center gap-3">
        <div className="w-10 h-10 bg-black rounded-lg" />
        <span className="text-xl font-bold text-gray-900">
          SalesNest
        </span>
      </div>

      {/* ================= NAV ================= */}
      <nav className="px-4 mt-2 space-y-1">
        {navItems.map((item) => {
          // Fixed active state detection
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : item.href === '/training'
              ? pathname === '/training'  // Exact match for training hub
              : pathname.startsWith(item.href);

          return (
            <button
              key={item.href}
              onClick={() => router.push(item.href)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-colors',
                isActive
                  ? 'bg-teal-600 text-white'
                  : 'text-gray-800 hover:bg-gray-100'
              )}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* ================= BOTTOM ================= */}
      <div className="mt-auto px-4 pb-6">

        {/* Settings */}
        <button
          onClick={() => router.push('/settings')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold text-gray-800 hover:bg-gray-100"
        >
          <Settings className="w-5 h-5" />
          Setting
        </button>

        {/* Notifications */}
        <button
          onClick={() => router.push('/notifications')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold text-gray-800 hover:bg-gray-100"
        >
          <Bell className="w-5 h-5" />
          Notifications
        </button>

        {/* ================= USER ================= */}
        <div className="mt-6 flex items-center justify-between px-2 group">
          <div className="flex items-center gap-3 min-w-0">
            {user?.user_metadata?.avatar_url ? (
              <Image
                src={user.user_metadata.avatar_url}
                alt={displayName}
                width={40}
                height={40}
                className="rounded-full"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center">
                <span className="text-white font-semibold">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              </div>
            )}

            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 truncate">
                {displayName}
              </p>
              <p className="text-xs text-gray-500">
                Sales
              </p>
            </div>
          </div>

          <button
            onClick={signOut}
            className="
              text-gray-400 hover:text-gray-700
              opacity-0 group-hover:opacity-100
              transition
            "
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </aside>
  );
}