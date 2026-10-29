"use client";

import * as React from "react";
import { ArrowRight, BookOpen, Settings, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/** Props a call site may pass through to an icon. */
type IconProps = { className?: string; size?: number | string };

export type OnboardingChecklistStep = {
  id: string;
  title: string;
  description: string;
  /** Whether this step is complete (driven by live data in production). */
  done: boolean;
  icon: (props: IconProps) => React.ReactNode;
  /**
   * Optional tint for the icon shell (e.g. `bg-emerald-500/15 text-emerald-600`).
   * When set, used for both complete and incomplete rows instead of primary/muted.
   */
  iconClassName?: string;
  /**
   * Optional interactive toggle (demo / local-only).
   * Prefer `onSelect` for data-backed flows so users can’t fake completion.
   */
  onToggle?: (checked: boolean) => void;
  /** Row / checkbox activation — e.g. open editor for an incomplete step. */
  onSelect?: () => void;
  /**
   * Trailing control. Defaults: incomplete + `onSelect` → arrow; otherwise checkbox
   * when the step is interactive.
   */
  trailing?: "checkbox" | "arrow";
};

export type OnboardingChecklistCardProps = {
  title: string;
  description: React.ReactNode;
  steps: OnboardingChecklistStep[];
  /** Defaults to “Setup progress”. */
  progressLabel?: string;
  /** Optional badge / action in the header (e.g. Ready status). */
  headerAction?: React.ReactNode;
  ctaLabel: string;
  ctaDisabled?: boolean;
  onCta?: () => void;
  className?: string;
};

/**
 * Checklist card (onboarding-1): header + progress, step list with icons/checkboxes, full-width CTA.
 * Completion should come from real data — don’t let checkboxes invent “done” state in product surfaces.
 */
export function OnboardingChecklistCard({
  title,
  description,
  steps,
  progressLabel = "Setup progress",
  headerAction,
  ctaLabel,
  ctaDisabled = false,
  onCta,
  className,
}: OnboardingChecklistCardProps) {
  const total = steps.length;
  const completed = steps.filter((s) => s.done).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <Card
      className={cn(
        "h-full w-full gap-0 py-0 ring-1 ring-border/80",
        "bg-card text-card-foreground shadow-sm",
        className,
      )}
    >
      <CardHeader className="gap-2.5 space-y-0 p-5 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base font-semibold tracking-tight">{title}</CardTitle>
          {headerAction}
        </div>
        <CardDescription className="text-sm leading-relaxed">{description}</CardDescription>
        <div className="mt-1 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">{progressLabel}</span>
            <span className="tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">{completed}</span> of {total}
            </span>
          </div>
          <Progress
            value={pct}
            className="h-1.5"
            aria-label={`${completed} of ${total} steps completed`}
          />
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-0 px-5 pb-0">
        <Separator />
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isDone = step.done;
          const interactive = Boolean(step.onSelect || step.onToggle);
          const trailing =
            step.trailing ??
            (!isDone && step.onSelect && !step.onToggle ? "arrow" : "checkbox");

          return (
            <div key={step.id}>
              <div
                role={step.onSelect ? "button" : undefined}
                tabIndex={step.onSelect ? 0 : undefined}
                onClick={step.onSelect}
                onKeyDown={
                  step.onSelect
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          step.onSelect?.();
                        }
                      }
                    : undefined
                }
                className={cn(
                  "group flex items-start gap-3 rounded-lg py-3 text-left transition-colors",
                  step.onSelect &&
                    "-mx-2 cursor-pointer px-2 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50",
                )}
              >
                <div
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg transition-transform",
                    step.iconClassName
                      ? cn(step.iconClassName, !isDone && "opacity-80")
                      : isDone
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                    step.onSelect && "group-hover:scale-105",
                  )}
                >
                  <Icon className="size-4" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      isDone ? "text-muted-foreground line-through" : "text-foreground",
                    )}
                  >
                    {step.title}
                  </span>
                  <span className="text-xs leading-snug text-muted-foreground">{step.description}</span>
                </div>
                {trailing === "arrow" ? (
                  <span
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-foreground"
                    aria-hidden
                  >
                    <ArrowRight className="size-4" />
                  </span>
                ) : (
                  <Checkbox
                    checked={isDone}
                    disabled={!interactive || (isDone && !step.onToggle)}
                    onCheckedChange={(checked) => {
                      if (step.onToggle) {
                        step.onToggle(checked === true);
                        return;
                      }
                      if (checked === true && !isDone) step.onSelect?.();
                    }}
                    onClick={(event) => event.stopPropagation()}
                    aria-label={
                      isDone ? `"${step.title}" complete` : `Open "${step.title}" to complete`
                    }
                    className="mt-0.5"
                  />
                )}
              </div>
              {index < steps.length - 1 ? <Separator /> : null}
            </div>
          );
        })}
        <Separator />
      </CardContent>

      <CardFooter className="border-t-0 bg-transparent p-5 pt-3.5">
        <Button className="w-full gap-2" disabled={ctaDisabled} onClick={onCta}>
          {ctaLabel}
          <ArrowRight aria-hidden="true" />
        </Button>
      </CardFooter>
    </Card>
  );
}

/** Demo / playground — local toggle state only. Prefer {@link OnboardingChecklistCard} with live data. */
export default function OnboardingBlock() {
  const [done, setDone] = React.useState<Record<string, boolean>>({
    docs: true,
  });

  const steps: OnboardingChecklistStep[] = [
    {
      id: "docs",
      icon: (p) => <BookOpen aria-hidden="true" {...p} />,
      title: "Read the docs",
      description: "Explore guides and API references to understand the platform.",
      done: !!done.docs,
      onToggle: (checked) => setDone((prev) => ({ ...prev, docs: checked })),
    },
    {
      id: "team",
      icon: (p) => <Users aria-hidden="true" {...p} />,
      title: "Invite your team",
      description: "Bring your colleagues on board and assign roles.",
      done: !!done.team,
      onToggle: (checked) => setDone((prev) => ({ ...prev, team: checked })),
    },
    {
      id: "workspace",
      icon: (p) => <Settings aria-hidden="true" {...p} />,
      title: "Configure your workspace",
      description: "Set up integrations, notifications, and preferences.",
      done: !!done.workspace,
      onToggle: (checked) => setDone((prev) => ({ ...prev, workspace: checked })),
    },
  ];

  const allDone = steps.every((s) => s.done);

  return (
    <section className="flex w-full items-center justify-center bg-background px-6 py-12 text-foreground">
      <OnboardingChecklistCard
        className="max-w-md"
        title="Welcome To Acme"
        description="Let's get your workspace ready in just a few steps. Complete the checklist below to unlock everything Acme has to offer."
        steps={steps}
        ctaLabel={allDone ? "Finish Setup" : "Get Started"}
        ctaDisabled={!allDone}
      />
    </section>
  );
}
