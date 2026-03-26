'use client';

import { motion } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { TEAMS_REPORTING_POINTS } from './teamsReportingPoints';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

interface TeamsReportingCardGridProps {
  /** Teams page uses h3; landing section uses h4 for nested heading semantics */
  cardHeadingTag?: 'h3' | 'h4';
}

export function TeamsReportingCardGrid({ cardHeadingTag = 'h3' }: TeamsReportingCardGridProps) {
  const Heading = cardHeadingTag;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {TEAMS_REPORTING_POINTS.map((item, index) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.title}
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: index * 0.08 }}
          >
            <Card className="h-full border-border shadow-soft">
              <CardContent className="p-6">
                <Icon className="h-8 w-8 text-primary" />
                <Heading className="text-lg font-semibold text-foreground mt-4">{item.title}</Heading>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{item.description}</p>
              </CardContent>
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}
