"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { StandardReadPayload } from "../standardReadTypes";
import { renderInlineMarkup } from "../renderInlineMarkup";
import {
  resolveInteractionFormat,
  type InteractionCluster,
  type InteractionFormat,
} from "../resolveInteractionFormat";
import {
  AnnotateExample,
  BattlecardPrompt,
  ColumnToggle,
  FlipCardStack,
  NarrationToggle,
  OrderTheFlow,
  PredictThenMeet,
  TuneTheLine,
  type InteractionArtifact,
} from "../interactions";
import {
  addBattlecard,
  type Battlecard,
  type BattlecardSourceFormat,
} from "../../battlecardStorage";

const fontApp = "var(--font-app)";

export interface StandardReadLessonProps {
  payload: StandardReadPayload;
  onComplete: () => void;
  /** Reserved for admin preview parity with legacy lesson components. */
  variant?: "learner" | "admin";
  /** Original block_type for format routing allowlists. */
  blockType?: string;
  /** Pre-normalization screen.payload for shape-based formats. */
  rawContent?: Record<string, unknown>;
  moduleId?: string;
  blockId?: string;
}

function ReadLessonHeader({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <header className="mb-8 border-b border-[color:var(--line2)] pb-6">
      <p
        className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]"
        style={{ fontFamily: fontApp }}
      >
        {eyebrow?.trim() || "Read"}
      </p>

      <h1
        className="mt-2 text-3xl font-extrabold tracking-tight text-[color:var(--t1)] md:text-4xl"
        style={{ fontFamily: fontApp }}
      >
        {renderInlineMarkup(title.replace(/^#{1,2}\s+/, ""))}
      </h1>

      <motion.div
        aria-hidden
        className="mt-3 h-[3px] w-14 rounded-full bg-[color:var(--blue)]"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.4, delay: 0.08 }}
        style={{ originX: 0 }}
      />
    </header>
  );
}

function PointMomentBlock({ moment }: { moment: StandardReadMoment }) {
  const label = moment.label?.trim();

  return (
    <div className="space-y-2">
      {label ? (
        <p
          className="text-sm font-semibold text-[color:var(--blue)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(label)}
        </p>
      ) : null}
      {renderStyledBlock(moment.text, { style: { fontFamily: fontApp } })}
      {moment.caption ? (
        <p
          className="text-[13px] leading-relaxed text-[color:var(--t2)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </div>
  );
}

function PointMomentsFlow({ moments }: { moments: StandardReadMoment[] }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0 },
      }}
      className="space-y-6"
    >
      {moments.map((moment, i) => (
        <PointMomentBlock key={`point-${i}-${moment.text.slice(0, 24)}`} moment={moment} />
      ))}
    </motion.div>
  );
}

function HighlightMomentCard({
  moment,
  tone,
}: {
  moment: StandardReadMoment;
  tone: "quote" | "avoid";
}) {
  const heading = momentLabel(moment, tone === "quote" ? "Say this" : "Not this");
  const isQuote = tone === "quote";

  return (
    <article
      className={cn(
        "h-full rounded-2xl border border-[color:var(--line2)] p-5 sm:p-6",
        "bg-[color:var(--s2)]",
      )}
    >
      <h3
        className={cn(
          "mb-3 text-lg font-bold",
          isQuote ? "text-[color:var(--blue)]" : "text-[color:var(--a)]",
        )}
        style={{ fontFamily: fontApp }}
      >
        {heading}
      </h3>
      {renderStyledBlock(moment.text, {
        className: 'text-[15px] leading-[1.65] sm:text-base text-[color:var(--t1)]',
        style: { fontFamily: fontApp },
      })}
      {moment.caption ? (
        <p
          className="mt-3 text-[13px] leading-relaxed text-[color:var(--muted-foreground)]"
          style={{ fontFamily: fontApp }}
        >
          {renderInlineMarkup(moment.caption)}
        </p>
      ) : null}
    </article>
  );
}

function ExamplePairRow({
  quote,
  avoid,
}: {
  cluster: InteractionCluster;
  variant: "learner" | "admin";
  onComplete: () => void;
  onArtifact: (artifact: InteractionArtifact) => void;
}) {
  switch (cluster.format) {
    case "flip_card_stack":
      return (
        <FlipCardStack
          moments={cluster.moments}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    case "predict_then_meet":
      return (
        <PredictThenMeet
          traits={cluster.traits}
          oftenPrioritizes={cluster.oftenPrioritizes}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    case "order_the_flow":
      return (
        <OrderTheFlow
          items={cluster.items}
          label={cluster.label}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    case "tune_the_line":
      return (
        <TuneTheLine
          blockType={cluster.blockType}
          raw={cluster.raw}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    case "annotate_example":
      return (
        <AnnotateExample
          quote={cluster.quote}
          avoid={cluster.avoid}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    case "column_toggle":
      return (
        <ColumnToggle
          columns={cluster.columns}
          variant={variant}
          onComplete={onComplete}
          onArtifact={onArtifact}
        />
      );
    default:
      return null;
  }
}

export function StandardReadLesson({
  payload,
  onComplete,
  variant = "learner",
  blockType = "read",
  rawContent,
  moduleId = "",
  blockId = "",
}: StandardReadLessonProps) {
  const { title, eyebrow, moments } = payload;
  const userId = useAuthStore((s) => s.user?.id) ?? "anonymous";
  const completedRef = useRef(false);
  const artifactsRef = useRef<InteractionArtifact[]>([]);
  const completedClustersRef = useRef<Set<number>>(new Set());
  const [harvestedCard, setHarvestedCard] = useState<Battlecard | null>(null);
  const [showHarvest, setShowHarvest] = useState(false);

  const clusters = useMemo(
    () =>
      resolveInteractionFormat({
        moments,
        rawContent: rawContent ?? {},
        blockType,
      }),
    [moments, rawContent, blockType],
  );

  const markLessonComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const harvestBattlecard = useCallback(() => {
    const artifacts = artifactsRef.current;
    if (!artifacts.length || !moduleId || !blockId) return;

    const formats = new Set(artifacts.map((a) => a.sourceFormat));
    const sourceFormat: BattlecardSourceFormat =
      formats.size === 1
        ? (artifacts[0].sourceFormat as InteractionFormat)
        : "mixed";

    const content = artifacts
      .map((a) => (a.label ? `${a.label}: ${a.content}` : a.content))
      .join("\n\n")
      .slice(0, 800);

    const card = addBattlecard({
      repId: userId,
      moduleId,
      blockId,
      sourceFormat,
      harvestedContent: content,
    });
    setHarvestedCard(card);
    setShowHarvest(true);
  }, [blockId, moduleId, userId]);

  // Admin / empty: unlock immediately. Remount via key={blockId} resets refs.
  useEffect(() => {
    if (variant === "admin" || clusters.length === 0) {
      markLessonComplete();
    }
  }, [variant, clusters.length, markLessonComplete]);

  const handleClusterComplete = useCallback(
    (clusterIndex: number) => {
      if (completedClustersRef.current.has(clusterIndex)) return;
      const next = new Set(completedClustersRef.current);
      next.add(clusterIndex);
      completedClustersRef.current = next;
      if (next.size >= clusters.length) {
        harvestBattlecard();
        markLessonComplete();
      }
    },
    [clusters.length, harvestBattlecard, markLessonComplete],
  );

  const handleArtifact = useCallback((artifact: InteractionArtifact) => {
    artifactsRef.current = [...artifactsRef.current, artifact];
  }, []);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={cn(
        "flex w-full shrink-0 flex-col items-center px-6 pt-8",
        variant === "learner" ? "pb-28" : "pb-6",
      )}
    >
      <div className="w-full max-w-4xl">
        <ReadLessonHeader eyebrow={eyebrow} title={title} />

        <motion.div
          className="flex flex-col gap-8"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.07 } },
          }}
        >
          {clusters.map((cluster, i) => (
            <motion.div
              key={`${cluster.format}-${i}`}
              variants={{
                hidden: { opacity: 0, y: 8 },
                visible: { opacity: 1, y: 0 },
              }}
            >
              <ClusterRenderer
                cluster={cluster}
                variant={variant}
                onComplete={() => handleClusterComplete(i)}
                onArtifact={handleArtifact}
              />
            </motion.div>
          ))}
        </motion.div>

        <BattlecardPrompt
          card={harvestedCard}
          visible={showHarvest}
          onDismiss={() => setShowHarvest(false)}
        />
      </div>
    </motion.div>
  );
}
