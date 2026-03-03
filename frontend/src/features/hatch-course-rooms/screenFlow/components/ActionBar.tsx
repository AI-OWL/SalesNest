"use client";

import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

export interface ActionBarProps {
  onContinue: () => void;
  onBack?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  showBack?: boolean;
  /** Left-side completion message shown when activity is done, e.g. "// VALUE PROP UNLOCKED" */
  barMsg?: string;
  /** "primary" = red btn (default) | "cyan" = cyan btn */
  variant?: "primary" | "cyan";
  /** When true, show green bar + success celebration */
  successFlash?: boolean;
  /** When true, show red bar + Wrong (e.g. wrong answer) */
  failFlash?: boolean;
  className?: string;
}

export function ActionBar({
  onContinue,
  onBack,
  continueDisabled = false,
  continueLabel = "Continue",
  showBack = false,
  barMsg,
  variant = "primary",
  successFlash = false,
  failFlash = false,
  className,
}: ActionBarProps) {
  const isCyan = variant === "cyan";
  const showFail = failFlash && !successFlash;

  return (
    <footer
      className={cn(
        "fixed bottom-0 left-0 right-0 z-[100] relative",
        "flex items-center justify-end gap-3",
        "px-5 sm:px-6 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]",
        "backdrop-blur-md border-t shadow-[0_-2px_12px_hsl(var(--foreground)/0.04)]",
        "transition-colors duration-300",
        showFail
          ? "bg-[hsl(var(--destructive)/0.12)] border-[hsl(var(--destructive)/0.35)]"
          : successFlash
          ? "bg-[hsl(var(--success)/0.12)] border-[hsl(var(--success)/0.35)]"
          : "bg-background/98 border-border/80",
        className
      )}
    >
      <AnimatePresence>
        {showFail && (
          <motion.span
            key="fail"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute text-[hsl(var(--destructive))] text-lg font-bold"
            style={{ left: "24%", top: "50%", transform: "translate(-50%, -50%)" }}
          >
            ✗ Wrong
          </motion.span>
        )}
        {successFlash && !showFail && (
          <SuccessCelebration key="celebration" />
        )}
      </AnimatePresence>
      {barMsg && (
        <p className="flex-1 font-jakarta font-bold text-[0.9rem] tracking-[0.04em] text-foreground/90">
          {barMsg}
        </p>
      )}

      {showBack && onBack && (
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          className={cn(
            "h-10 px-4 rounded-lg gap-1.5",
            "font-jakarta font-semibold text-[0.875rem] tracking-[0.04em] normal-case",
            "text-muted-foreground hover:text-foreground hover:bg-muted/60",
            "transition-colors duration-150"
          )}
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </Button>
      )}

      <Button
        type="button"
        onClick={onContinue}
        disabled={continueDisabled}
        className={cn(
          "h-10 px-5 rounded-lg gap-2 min-w-[120px]",
          "font-jakarta font-bold text-[0.875rem] tracking-[0.04em] normal-case",
          "inline-flex items-center justify-center",
          "transition-all duration-150",
          continueDisabled
            ? "bg-muted/80 text-muted-foreground cursor-not-allowed"
            : showFail
            ? "bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))] hover:opacity-90"
            : successFlash
            ? "bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))] hover:opacity-90"
            : isCyan
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        )}
      >
        {continueLabel} →
      </Button>
    </footer>
  );
}

function SuccessCelebration() {
  const particles = Array.from({ length: 10 }, (_, i) => ({
    id: i,
    angle: (i / 10) * 360 + Math.random() * 30,
    delay: i * 0.03,
  }));
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center">
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, scale: 1, x: 0, y: 0 }}
          animate={{
            opacity: 0,
            scale: 0.2,
            x: Math.cos((p.angle * Math.PI) / 180) * 120,
            y: Math.sin((p.angle * Math.PI) / 180) * 80 - 40,
          }}
          transition={{ duration: 0.7, delay: p.delay, ease: "easeOut" }}
          className="absolute w-2 h-2 rounded-sm bg-[hsl(var(--success))]"
          style={{ left: "50%", top: "50%" }}
        />
      ))}
      <motion.span
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 14 }}
        className="absolute text-[hsl(var(--success))] text-lg font-bold"
        style={{ top: "50%", left: "24%", transform: "translate(-50%, -50%)" }}
      >
        ✓ Correct!
      </motion.span>
    </div>
  );
}