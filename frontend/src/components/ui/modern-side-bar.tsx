'use client'

import * as React from 'react'
import {
  Home,
  User,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  FileText,
  Bell,
  Search,
  HelpCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface NavigationItem {
  id: string
  name: string
  icon: React.ComponentType<{ className?: string }>
  href: string
  badge?: string
}

interface SidebarProps {
  className?: string
}

const navigationItems: NavigationItem[] = [
  { id: 'dashboard', name: 'Dashboard', icon: Home, href: '/dashboard' },
  { id: 'analytics', name: 'Analytics', icon: BarChart3, href: '/analytics' },
  { id: 'documents', name: 'Documents', icon: FileText, href: '/documents', badge: '3' },
  { id: 'notifications', name: 'Notifications', icon: Bell, href: '/notifications', badge: '12' },
  { id: 'profile', name: 'Profile', icon: User, href: '/profile' },
  { id: 'settings', name: 'Settings', icon: Settings, href: '/settings' },
  { id: 'help', name: 'Help & support', icon: HelpCircle, href: '/help' },
]

export function Sidebar({ className = '' }: SidebarProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const [isCollapsed, setIsCollapsed] = React.useState(false)
  const [activeItem, setActiveItem] = React.useState('dashboard')

  React.useEffect(() => {
    const handleResize = () => {
      setIsOpen(window.innerWidth >= 768)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const toggleSidebar = () => setIsOpen((v) => !v)
  const toggleCollapse = () => setIsCollapsed((v) => !v)

  const handleItemClick = (itemId: string) => {
    setActiveItem(itemId)
    if (window.innerWidth < 768) setIsOpen(false)
  }

  return (
    <>
      <button
        onClick={toggleSidebar}
        className="fixed left-5 top-5 z-50 rounded-xl border border-border bg-card p-2.5 shadow-sm md:hidden"
        aria-label="Toggle sidebar"
      >
        {isOpen ? <X className="h-5 w-5 text-muted-foreground" /> : <Menu className="h-5 w-5 text-muted-foreground" />}
      </button>

      {isOpen ? <div className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] md:hidden" onClick={toggleSidebar} /> : null}

      <div
        className={cn(
          'fixed left-0 top-0 z-40 flex h-full flex-col border-r border-border bg-[var(--bg-surface)] transition-all duration-300 ease-in-out',
          isOpen ? 'translate-x-0' : '-translate-x-full',
          isCollapsed ? 'w-20' : 'w-[18rem]',
          'md:static md:z-auto md:translate-x-0',
          className,
        )}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-4">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-sm">
                <span className="text-sm font-bold text-primary-foreground">S</span>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground">SalesNest</span>
                <span className="text-xs text-muted-foreground">Workspace</span>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-sm">
              <span className="text-sm font-bold text-primary-foreground">S</span>
            </div>
          )}

          <button
            onClick={toggleCollapse}
            className="hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted md:flex"
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {!isCollapsed ? (
          <div className="px-3 py-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search"
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        ) : null}

        <nav className="flex-1 overflow-y-auto px-2 py-1.5">
          <ul className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon
              const isActive = activeItem === item.id
              return (
                <li key={item.id}>
                  <button
                    onClick={() => handleItemClick(item.id)}
                    className={cn(
                      'group relative flex w-full items-center rounded-lg text-left transition-colors',
                      isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5',
                      isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                    title={isCollapsed ? item.name : undefined}
                  >
                    <Icon className={cn('h-4.5 w-4.5 shrink-0', isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />

                    {!isCollapsed ? (
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className={cn('text-sm', isActive ? 'font-medium' : 'font-normal')}>{item.name}</span>
                        {item.badge ? <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-medium">{item.badge}</span> : null}
                      </div>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="mt-auto border-t border-border p-3">
          <button
            onClick={() => handleItemClick('logout')}
            className={cn(
              'group flex w-full items-center rounded-lg text-left text-sm text-red-500 transition-colors hover:bg-red-500/10 hover:text-red-400',
              isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2.5',
            )}
            title={isCollapsed ? 'Logout' : undefined}
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            {!isCollapsed ? <span>Logout</span> : null}
          </button>
        </div>
      </div>
    </>
  )
}
