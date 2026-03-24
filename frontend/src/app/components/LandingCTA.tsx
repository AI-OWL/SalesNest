'use client';

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

export function LandingCTA() {
  const router = useRouter();

  return (
    <section className="py-20 sm:py-28 px-6">
      <motion.div
        variants={fadeIn}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border bg-card px-6 py-12 sm:px-12 sm:py-14 text-center shadow-elevated"
      >
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Sparkles className="h-6 w-6" aria-hidden />
        </div>
        <h2 className="relative mt-5 text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
          Your next quarter starts with better reps, not more tools.
        </h2>
        <p className="relative mt-4 text-muted-foreground max-w-xl mx-auto leading-relaxed">
          Roll out voice training, persona libraries, and CRM-backed practice in one platform—so
          every session moves the number you care about.
        </p>
        <div className="relative mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button
            variant="default"
            size="xl"
            className="shadow-glow"
            onClick={() => router.push('/onboarding')}
          >
            Get started free
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
          <Button variant="outline" size="xl" asChild>
            <a href="#demo">Talk to sales</a>
          </Button>
        </div>
      </motion.div>
    </section>
  );
}
