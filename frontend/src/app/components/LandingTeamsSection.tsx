'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TeamsReportingCardGrid } from '@/app/components/TeamsReportingCardGrid';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

export function LandingTeamsSection() {
  return (
    <section id="teams" className="scroll-mt-28 py-28 px-6 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-3xl mx-auto"
        >
          <div className="inline-flex items-center gap-2 text-primary text-sm font-semibold uppercase tracking-wide">
            <Building2 className="h-4 w-4" />
            For B2B revenue teams
          </div>
          <h2 className="mt-4 text-3xl sm:text-4xl font-bold text-foreground tracking-tight">
            Roll out practice that scales — with reporting your leadership trusts
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            SalesNest helps enablement and sales leaders deploy AI roleplay, measure adoption, and prove impact.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" className="rounded-lg" asChild>
              <Link href="/teams#contact">Contact us</Link>
            </Button>
            <Button size="lg" variant="outline" className="rounded-lg" asChild>
              <Link href="/#demo">Request a demo</Link>
            </Button>
          </div>
        </motion.div>

        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="text-center mt-20 mb-14"
        >
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Reporting your stakeholders actually use
          </h3>
          <p className="text-muted-foreground mt-3 text-lg max-w-2xl mx-auto">
            Give VPs and enablement a clear picture of practice volume, skill gaps, and momentum across the org.
          </p>
        </motion.div>

        <TeamsReportingCardGrid cardHeadingTag="h4" />
      </div>
    </section>
  );
}
