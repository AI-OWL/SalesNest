import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase/client';
import {
  PlanType,
  getPlanConfig,
  canAccessFeature,
  getMaxLevels,
  getMaxSkills,
} from '@/config/stripe-config';

export interface Subscription {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_type: PlanType;
  status: 'active' | 'canceled' | 'past_due' | 'trialing';
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useSubscription() {
  const { user } = useAuthStore();

  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSubscription(null);
      setLoading(false);
      return;
    }

    let mounted = true;

    const fetchSubscription = async () => {
      try {
        setLoading(true);
        setError(null);

        const { data, error } = await supabase
          .from('subscriptions')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!mounted) return;

        // Normalize DB → FE contract (free → FREE)
        const normalized = data
          ? {
              ...data,
              plan_type: data.plan_type.toUpperCase() as PlanType,
            }
          : null;

        setSubscription(normalized);
      } catch (err: any) {
        if (!mounted) return;
        console.error('[useSubscription] Fetch error:', err);
        setError(err.message ?? 'Failed to load subscription');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchSubscription();

    // Realtime subscription updates (READ-ONLY)
    const channel = supabase
      .channel(`subscription-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('[useSubscription] Realtime update:', payload);

          if (payload.eventType === 'DELETE') {
            setSubscription(null);
            return;
          }

          const updated = payload.new as any;

          setSubscription({
            ...updated,
            plan_type: updated.plan_type.toUpperCase() as PlanType,
          });
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [user]);

  // ---- Derived helpers (SAFE even when subscription is null) ----

  const planType: PlanType = subscription?.plan_type ?? 'FREE';

  const isPro = planType === 'PRO';
  const isEnterprise = planType === 'ENTERPRISE';
  const isFree = planType === 'FREE';
  const isPremium = isPro || isEnterprise;

  const isActive =
    subscription?.status === 'active' ||
    subscription?.status === 'trialing';

  const planConfig = getPlanConfig(planType);

  const maxLevels = getMaxLevels(planType);
  const maxSkills = getMaxSkills(planType);

  const canAccessLevel = (level: number) => level <= maxLevels;
  const canAccessSkill = (skillIndex: number) => skillIndex < maxSkills;

  const hasAccess = (feature: string) =>
    canAccessFeature(planType, feature as any);

  const needsUpgrade = (requiredPlan: PlanType) => {
    const hierarchy: Record<PlanType, number> = {
      FREE: 0,
      PRO: 1,
      ENTERPRISE: 2,
    };

    return hierarchy[planType] < hierarchy[requiredPlan];
  };

  return {
    subscription,
    loading,
    error,
    isPro,
    isEnterprise,
    isFree,
    isPremium,
    isActive,
    planConfig,
    hasAccess,
    maxLevels,
    maxSkills,
    canAccessLevel,
    canAccessSkill,
    needsUpgrade,
  };
}
