'use client';

import { motion } from 'framer-motion';

const fadeIn = {
  hidden: { opacity: 0, scale: 0.97 },
  visible: { opacity: 1, scale: 1 },
};

export function LandingProductPreview() {
  return (
    <motion.div
      variants={fadeIn}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay: 0.3 }}
      className="w-full max-w-5xl mx-auto mt-16 px-4"
    >
      <div className="rounded-2xl border border-border shadow-elevated bg-card overflow-hidden ring-1 ring-border/50">
        {/* Browser top bar */}
        <div className="flex items-center gap-2 px-4 py-3 bg-surface border-b border-border">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-destructive/70" />
            <div className="w-3 h-3 rounded-full bg-warning/70" />
            <div className="w-3 h-3 rounded-full bg-success/70" />
          </div>
          <span className="text-xs text-muted-foreground ml-2 font-medium">SalesNest</span>
        </div>

        {/* Demo video */}
        <video
          autoPlay
          muted
          loop
          playsInline
          poster="/demo-poster.jpg"
          className="w-full"
        >
          <source src="/demo.mp4" type="video/mp4" />
        </video>
      </div>
    </motion.div>
  );
}
