'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookOpen, CircleHelp, Layers, Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const resources = [
  {
    title: 'Product tour',
    description: 'See AI roleplay, scoring, and team practice in the overview above — or start a free account to try it live.',
    icon: Layers,
    href: '/#features',
    cta: 'Explore features',
  },
  {
    title: 'Help center',
    description: 'Guides for training, billing, integrations, and troubleshooting.',
    icon: CircleHelp,
    href: 'https://salesnest.ai/help',
    cta: 'Visit help',
    external: true,
  },
  {
    title: 'For revenue teams',
    description: 'Rollout playbooks, admin reporting, and security for B2B orgs.',
    icon: BookOpen,
    href: '/teams',
    cta: 'Teams & enterprise',
  },
  {
    title: "What's next",
    description: 'We ship improvements weekly. Request a demo to see the roadmap and upcoming releases.',
    icon: Sparkles,
    href: '/#demo',
    cta: 'Request a demo',
  },
];

export function LandingResourcesSection() {
  return (
    <section id="resources" className="py-28 px-6 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-14"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight">Resources</h2>
          <p className="text-muted-foreground mt-3 text-lg max-w-2xl mx-auto">
            Everything you need to evaluate SalesNest, onboard reps, and get support.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {resources.map((item, index) => {
            const Icon = item.icon;
            const inner = (
              <Card className="h-full border-border hover:border-border-strong transition-colors shadow-soft hover:shadow-elevated">
                <CardContent className="p-6 flex flex-col h-full">
                  <div className="flex items-center gap-3 text-primary">
                    <Icon className="h-5 w-5" />
                    <h3 className="text-lg font-semibold text-foreground">{item.title}</h3>
                  </div>
                  <p className="text-sm text-muted-foreground mt-3 flex-1 leading-relaxed">
                    {item.description}
                  </p>
                  <span className="text-sm font-medium text-primary mt-4">{item.cta} →</span>
                </CardContent>
              </Card>
            );

            return (
              <motion.div
                key={item.title}
                variants={fadeIn}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.06 }}
              >
                {item.external ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block h-full focus-ring rounded-xl"
                  >
                    {inner}
                  </a>
                ) : (
                  <Link href={item.href} className="block h-full focus-ring rounded-xl">
                    {inner}
                  </Link>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
