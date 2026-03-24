'use client';

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { LandingProductPreview } from './LandingProductPreview';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

export function LandingHero() {
  const router = useRouter();

  return (
    <section className="pt-24 pb-32 px-6">
      <div className="max-w-6xl mx-auto text-center">
        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted-foreground"
        >
          Trusted by modern sales teams
        </motion.div>

        <motion.h1
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5 }}
          className="mt-5 text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.08] text-foreground"
        >
          Train smarter.
          <br />
          <span className="text-primary">
            Close more.
          </span>
        </motion.h1>

        <motion.p
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto"
        >
          AI roleplay, real-time scoring, and gamified practice — so your team
          is always getting better.
        </motion.p>

        <motion.div
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-10 flex items-center justify-center gap-3 flex-wrap"
        >
          <Button
            variant="default"
            size="xl"
            className="shadow-btn-3d translate-y-0 hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100"
            onClick={() => router.push('/onboarding')}
          >
            Get Started Free
          </Button>
          <Button
            variant="outline"
            size="xl"
            onClick={() => router.push('/#demo')}
          >
            View Demo
          </Button>
        </motion.div>

        <LandingProductPreview />
      </div>
    </section>
  );
}
