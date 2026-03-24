'use client';

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { LandingProductPreview } from './LandingProductPreview';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const heroPills = [
  'Voice + AI personas',
  'DISC & objections',
  'Lead intelligence',
  'HubSpot · Salesforce · FUB',
];

export function LandingHero() {
  const router = useRouter();

  return (
    <section className="relative pt-20 pb-28 sm:pt-24 sm:pb-32 px-6 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-gradient-surface opacity-90" aria-hidden />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[min(56rem,100vw)] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute top-1/2 right-0 h-72 w-72 translate-x-1/3 -translate-y-1/2 rounded-full bg-secondary/15 blur-3xl"
        aria-hidden
      />

      <div className="relative max-w-6xl mx-auto text-center">
        <motion.p
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.45 }}
          className="text-sm font-medium text-primary"
        >
          AI-powered sales training platform
        </motion.p>

        <motion.h1
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.05 }}
          className="mt-3 text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.08] text-foreground"
        >
          Train on real conversations.
          <br />
          <span className="text-gradient-primary">Close with confidence.</span>
        </motion.h1>

        <motion.p
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.12 }}
          className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed"
        >
          Practice with dynamic AI buyer personas—industry-aware, DISC-typed, and wired for
          objections. Add voice sessions, lead research, CRM sync, and scoring so your team
          improves where it matters.
        </motion.p>

        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.18 }}
          className="mt-6 flex flex-wrap items-center justify-center gap-2"
        >
          {heroPills.map((label) => (
            <span
              key={label}
              className="inline-flex items-center rounded-full border border-border bg-card/80 px-3 py-1 text-xs font-medium text-foreground shadow-soft backdrop-blur-sm"
            >
              {label}
            </span>
          ))}
        </motion.div>

        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.28 }}
          className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3"
        >
          <Button
            variant="default"
            size="xl"
            className="w-full sm:w-auto shadow-btn-3d translate-y-0 hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100"
            onClick={() => router.push('/onboarding')}
          >
            Get started free
          </Button>
          <Button
            variant="outline"
            size="xl"
            className="w-full sm:w-auto"
            asChild
          >
            <a href="#features">Explore the product</a>
          </Button>
        </motion.div>

        <LandingProductPreview />
      </div>
    </section>
  );
}
