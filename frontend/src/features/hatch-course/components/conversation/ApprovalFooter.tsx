'use client';

import { motion } from 'framer-motion';
import { RefreshCw, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface ApprovalFooterProps {
  onRegenerate: () => void;
  onApprove: () => void;
  regenerating?: boolean;
  approving?: boolean;
  className?: string;
}

export function ApprovalFooter({
  onRegenerate,
  onApprove,
  regenerating = false,
  approving = false,
  className,
}: ApprovalFooterProps) {
  const isLoading = regenerating || approving;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'sticky bottom-0 left-0 right-0 flex items-center justify-between gap-4 border-t border-border/80 bg-card/95 p-3 backdrop-blur-sm dark:border-white/[0.06] dark:bg-[var(--sn-bg-elevated)]/95',
        className,
      )}
    >
      <Button
        variant="outline"
        onClick={onRegenerate}
        disabled={isLoading}
        className="gap-2"
      >
        {regenerating ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Regenerating...
          </>
        ) : (
          <>
            <RefreshCw className="w-4 h-4" />
            Regenerate Structure
          </>
        )}
      </Button>

      <Button
        onClick={onApprove}
        disabled={isLoading}
        className={cn(
          'gap-2 shadow-none transition-opacity hover:translate-y-0 active:translate-y-0',
          'bg-[var(--sn-red,hsl(var(--primary)))] text-white hover:bg-[var(--sn-red-hover,hsl(var(--primary)))] hover:opacity-95',
        )}
      >
        {approving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Creating...
          </>
        ) : (
          <>
            <CheckCircle2 className="w-4 h-4" />
            Approve &amp; Create
          </>
        )}
      </Button>
    </motion.div>
  );
}
