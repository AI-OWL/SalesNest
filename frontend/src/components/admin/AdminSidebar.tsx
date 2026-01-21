"use client";

import type React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  ScrollText,
  DollarSign,
  ArrowLeft,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import type { UserRole } from "@/store/authStore";

const adminNav: Array<{
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}> = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, roles: ["admin", "superadmin"] },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["admin", "superadmin"] },
  { href: "/admin/costs", label: "Costs", icon: DollarSign, roles: ["admin", "superadmin"] },
  { href: "/admin/roles", label: "Roles & Permissions", icon: ShieldCheck, roles: ["admin", "superadmin"] },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText, roles: ["admin", "superadmin"] },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const { role } = useAuthStore();
  const visibleNav = adminNav.filter((i) => (role ? i.roles.includes(role) : false));

  return (
    <aside className="w-full">
      <div className="rounded-2xl border border-border bg-surface shadow-elevated p-3">
        <div className="flex items-center justify-between px-2 py-2">
          <div>
            <div className="text-sm font-semibold text-foreground">Admin Panel</div>
            <div className="text-xs text-muted-foreground">SalesNest</div>
          </div>
          <Link href="/">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <nav className="mt-2 flex flex-col gap-1">
          {visibleNav.map((item) => {
            const isActive =
              pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <Button
                  variant={isActive ? "default" : "ghost"}
                  className={cn(
                    "w-full justify-start gap-3",
                    isActive && "bg-primary text-primary-foreground"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Button>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}

