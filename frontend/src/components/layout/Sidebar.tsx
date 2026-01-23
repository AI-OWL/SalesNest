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
  Layers, // Using Layers as a placeholder for the logo icon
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
        border-r border-gray-200
        flex flex-col
        z-50
      "
    >
      {/* ================= LOGO ================= */}
      <div className="px-6 py-8 flex items-center gap-3">
        {/* Placeholder for the specific logo icon in the image */}
        <div className="w-8 h-8 rounded-full bg-violet-100 flex items-center justify-center">
             <Layers className="w-5 h-5 text-violet-600" />
        </div>
        <span className="text-2xl font-bold text-violet-600 tracking-tight">
          SalesNest
        </span>
      </div>

      {/* ================= NAV ================= */}
      <nav className="px-4 mt-4 space-y-2 flex-1">
        {navItems.map((item) => {
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : item.href === '/training'
              ? pathname === '/training'
              : pathname.startsWith(item.href);

          return (
            <button
              key={item.href}
              onClick={() => router.push(item.href)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                isActive
                  ? 'bg-[#8B5CF6] text-white shadow-md shadow-violet-200' // The specific purple from your image
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <item.icon className={cn("w-5 h-5", isActive ? "text-white" : "text-gray-500")} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* ================= BOTTOM ================= */}
      <div className="px-4 pb-8 space-y-2">

        {/* Settings */}
        <button
          onClick={() => router.push('/settings')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Settings className="w-5 h-5 text-gray-500" />
          Setting
        </button>

        {/* Notifications */}
        <button
          onClick={() => router.push('/notifications')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Bell className="w-5 h-5 text-gray-500" />
          Notifications
        </button>

        <div className="pt-4 mt-2">
            {/* ================= USER ================= */}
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
                <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center border border-gray-100">
                     {/* Using the image from your screenshot style */}
                    <img 
                        src="https://api.dicebear.com/7.x/avataaars/svg?seed=Catherine" 
                        alt="Avatar"
                        className="w-8 h-8 rounded-full"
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
                className="
                text-gray-400 hover:text-gray-700
                transition p-2
                "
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