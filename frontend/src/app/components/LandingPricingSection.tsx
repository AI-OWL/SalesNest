'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, Building2, Crown, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { STRIPE_PLANS } from '@/config/stripe-config';
import { SHOW_LANDING_PRICING } from '@/config/landing-flags';
import { useAuthStore } from '@/store/authStore';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const planMeta = {
  FREE: { icon: Zap, accent: 'text-secondary' },
  PRO: { icon: Crown, accent: 'text-primary' },
  ENTERPRISE: { icon: Building2, accent: 'text-accent' },
} as const;

export function LandingPricingSection() {
  if (!SHOW_LANDING_PRICING) {
    return null;
  }
  return <LandingPricingSectionVisible />;
}

function LandingPricingSectionVisible() {
  const { user, session, initialized, initialize } = useAuthStore();

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  const signedIn = Boolean(initialized && user && session && !user.is_anonymous);
  const billingHref = signedIn
    ? '/pricing'
    : `/auth/login?redirect=${encodeURIComponent('/pricing')}`;

  return (
    <section id="pricing" className="scroll-mt-28 py-28 px-6 border-t border-border">
      <div className="max-w-6xl mx-auto">
        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-14"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight">
            Simple pricing for every stage
          </h2>
          <p className="text-muted-foreground mt-3 text-lg max-w-2xl mx-auto">
            Start free, upgrade when your team is ready. Volume and security needs? We&apos;ll tailor
            Enterprise to your org.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(['FREE', 'PRO', 'ENTERPRISE'] as const).map((key, index) => {
            const plan = STRIPE_PLANS[key];
            const { icon: Icon, accent } = planMeta[key];
            const priceLabel =
              key === 'ENTERPRISE'
                ? 'Custom'
                : key === 'FREE'
                  ? '$0'
                  : `$${plan.price}/mo`;

            return (
              <motion.div
                key={key}
                variants={fadeIn}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.08 }}
              >
                <Card
                  className={`h-full flex flex-col ${key === 'PRO' ? 'border-primary/40 shadow-glow md:scale-[1.02]' : ''}`}
                >
                  <CardHeader className="pb-2">
                    <div className={`flex items-center gap-2 ${accent}`}>
                      <Icon className="h-5 w-5" />
                      <span className="text-sm font-semibold uppercase tracking-wide">{plan.name}</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground mt-3">{priceLabel}</p>
                    {key === 'ENTERPRISE' && (
                      <p className="text-sm text-muted-foreground">Seats, SSO, and contracts built for your org</p>
                    )}
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col pt-2">
                    <ul className="space-y-2.5 flex-1">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                          <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-8">
                      {key === 'ENTERPRISE' ? (
                        <Button variant="outline" className="w-full rounded-lg" asChild>
                          <Link href="/teams#contact">Contact sales</Link>
                        </Button>
                      ) : (
                        <Button className="w-full rounded-lg" asChild>
                          <Link href="/onboarding">{key === 'FREE' ? 'Start free' : 'Get Pro'}</Link>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-10">
          {signedIn
            ? 'Manage your plan and billing anytime on the '
            : 'Sign in to manage your plan and billing on the '}
          <Link href={billingHref} className="text-primary hover:underline">
            pricing page
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
