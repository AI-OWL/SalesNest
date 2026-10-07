import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Building2,
  UserPlus,
  TrendingUp,
  Zap,
  ReceiptText,
  Cloud,
  LifeBuoy,
  ShieldCheck,
  Flag,
} from 'lucide-react';

export type PlatformOpsNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

/** Sidebar links for `salesnest-admin` — mirrors platform ops console IA. */
export const PLATFORM_OPS_NAV_ITEMS: PlatformOpsNavItem[] = [
  { label: 'Home', href: '/ops/overview', icon: LayoutDashboard },
  { label: 'Clients', href: '/ops/clients', icon: Building2 },
  { label: 'Leads', href: '/ops/leads', icon: UserPlus },
  { label: 'Client Health', href: '/ops/engagement', icon: TrendingUp },
  { label: 'Generation Jobs', href: '/ops/generation', icon: Zap },
  { label: 'API Costs', href: '/ops/metering', icon: ReceiptText },
  { label: 'Infra Cost', href: '/ops/infra-cost', icon: Cloud },
  { label: 'Support', href: '/ops/support', icon: LifeBuoy },
  { label: 'Reliability', href: '/ops/reliability', icon: ShieldCheck },
  { label: 'Content Reports', href: '/ops/reports', icon: Flag },
];
