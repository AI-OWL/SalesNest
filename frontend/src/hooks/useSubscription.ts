import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { fetchBillingSubscription } from '@/features/billing/api';
import {
  PlanType,
  getPlanConfig,
  canAccessFeature,
  getMaxLevels,
  getMaxSkills,
  normalizePlanId,
  type PlanId,
} from '@/config/stripe-config';

export interface Subscription {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_type: PlanType;
  status: 'active' | 'canceled' | 'past_due' | 'trialing' | 'none';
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
        const res = await fetchBillingSubscription();
        if (!mounted) return;
        if (res.error || !res.data) {
          setSubscription(null);
          setError(res.error);
          return;
        }
        const planId = normalizePlanId(res.data.plan_type);
        setSubscription({
          id: res.data.billing_account_id || res.data.organization_id,
          user_id: user.id,
          stripe_customer_id: null,
          stripe_subscription_id: null,
          plan_type: planId,
          status: (res.data.status as Subscription['status']) || 'none',
          current_period_start: res.data.current_period_start,
          current_period_end: res.data.current_period_end,
          cancel_at_period_end: res.data.cancel_at_period_end,
          canceled_at: null,
          created_at: '',
          updated_at: '',
        });
      } catch (err: unknown) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Failed to load subscription');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void fetchSubscription();
    return () => {
      mounted = false;
    };
  }, [user]);

  const planId: PlanId = normalizePlanId(subscription?.plan_type);
  const planType: PlanType = planId;
  const isPro = planId === 'pro';
  const isEnterprise = planId === 'enterprise';
  const isFree = planId === 'none';
  const isPremium = planId !== 'none';
  const isActive = subscription?.status === 'active' || subscription?.status === 'trialing';
  const planConfig = getPlanConfig(planType);
  const maxLevels = getMaxLevels(planType);
  const maxSkills = getMaxSkills(planType);
  const canAccessLevel = (level: number) => level <= maxLevels;
  const canAccessSkill = (skillIndex: number) => skillIndex < maxSkills;
  const hasAccess = (feature: string) => canAccessFeature(planType, feature as never);
  const needsUpgrade = (requiredPlan: PlanType) => {
    const hierarchy: Record<PlanId, number> = {
      none: 0,
      starter: 1,
      growth: 2,
      pro: 3,
      enterprise: 4,
    };
    return hierarchy[normalizePlanId(String(requiredPlan))] > hierarchy[planId];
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
