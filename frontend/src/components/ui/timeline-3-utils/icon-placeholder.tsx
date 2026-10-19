'use client';

import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart2,
  Bell,
  Check,
  CreditCard,
  Flame,
  Info,
  MessageCircle,
  Package,
  Phone,
  Shield,
  Trophy,
  Upload,
  User,
  UserPlus,
  GitMerge,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const LUCIDE_MAP: Record<string, LucideIcon> = {
  GitMerge,
  Upload,
  MessageCircle,
  Check,
  UserPlus,
  AlertTriangle,
  BarChart2,
  Bell,
  CreditCard,
  Flame,
  Info,
  Package,
  Phone,
  Shield,
  Trophy,
  User,
};

type IconPlaceholderProps = {
  lucide?: string;
  icon?: LucideIcon;
  className?: string;
  size?: number | string;
};

/** Lucide-backed icon slot used by timeline demos and activity rows. */
export function IconPlaceholder({ lucide, icon: IconProp, className, size }: IconPlaceholderProps) {
  const Icon = IconProp ?? (lucide ? LUCIDE_MAP[lucide] : undefined) ?? Bell;
  const px = typeof size === 'number' ? size : undefined;
  return <Icon className={cn('size-2.5', className)} size={px} aria-hidden />;
}
