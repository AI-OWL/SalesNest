'use client';

import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Crown, Sparkles, X } from 'lucide-react';
import { STRIPE_PLANS, PlanType } from '@/config/stripe-config';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredPlan?: PlanType;
  feature?: string;
  message?: string;
}

export function UpgradeModal({
  isOpen,
  onClose,
  requiredPlan = 'PRO',
  feature,
  message,
}: UpgradeModalProps) {
  const router = useRouter();
  const plan = STRIPE_PLANS[requiredPlan];

  const handleUpgrade = () => {
    router.push('/settings?tab=pricing');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md border-2 border-primary/20 relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground opacity-70 transition-all hover:bg-muted hover:text-foreground hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <DialogHeader>
          <div className="flex items-center justify-center mb-4">
            <div className="w-20 h-20 bg-gradient-primary rounded-2xl flex items-center justify-center shadow-glow animate-bounce-slow">
              <Crown className="w-10 h-10 text-white" />
            </div>
          </div>

          <DialogTitle className="text-center text-2xl font-bold">
            <span className="text-gradient-primary">Upgrade to {plan.name}</span>
          </DialogTitle>

          <DialogDescription className="text-center text-base text-foreground">
            {message || `${feature || 'This feature'} is only available on the ${plan.name} plan.`}
          </DialogDescription>
        </DialogHeader>

        {/* Features Highlight */}
        <div className="bg-gradient-to-br from-surface to-surface-alt rounded-xl p-4 my-4 border border-border">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-5 h-5 text-primary" />
            <h4 className="font-semibold text-foreground">What you&apos;ll get:</h4>
          </div>

          <ul className="space-y-2">
            {plan.features.slice(0, 4).map((feat, index) => (
              <li key={index} className="flex items-center gap-2 text-sm text-foreground">
                <div className="w-1.5 h-1.5 bg-gradient-primary rounded-full" />
                {feat}
              </li>
            ))}
          </ul>
        </div>

        {/* Pricing */}
        <div className="text-center py-4 border-y border-border">
          <div className="text-3xl font-bold text-gradient-primary">
            ${plan.price}
            <span className="text-lg text-muted-foreground">/month</span>
          </div>
          {'annualPrice' in plan && plan.annualPrice && (
            <p className="text-sm text-muted-foreground mt-1">
              or ${plan.annualPrice}/year (save ${plan.price * 12 - plan.annualPrice})
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3 mt-4">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 rounded-full border-border hover:bg-surface"
          >
            Maybe Later
          </Button>
          <Button onClick={handleUpgrade} className="flex-1 btn-gamified">
            Upgrade Now
          </Button>
        </div>

        {/* Footer */}
        <p className="text-xs text-center text-muted-foreground mt-4">
          14-day free trial • Cancel anytime
        </p>
      </DialogContent>
    </Dialog>
  );
}
