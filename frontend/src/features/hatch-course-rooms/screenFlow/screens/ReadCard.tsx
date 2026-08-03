"use client";

import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import type { ReadScreen } from "../screenFlowTypes";

export interface ReadCardProps {
  screen: ReadScreen;
  onComplete: () => void;
  /** When false, hide the small READ/meta label above the title (used in admin preview). */
  showSectionTag?: boolean;
}

type ReadBlock = ReadScreen["payload"]["blocks"][number];

const fontApp = "var(--font-app)";

/**
 * ReadCard , Read block with title, body, steps, tactical cards (Avoid/Prefer), and directive.
 */
export function ReadCard({ screen, onComplete, showSectionTag = true }: ReadCardProps) {
  const { title, label, blocks, meta, typeTag } = screen.payload;

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  const { contentBlocks, ruleBlock } = useMemo(() => {
    const content: ReadBlock[] = [];
    let rule: ReadBlock | null = null;
    const blockList = Array.isArray(blocks) ? blocks : [];
    for (const b of blockList) {
      if (b.type === "rule" && (b.ruleLabel || b.content)) {
        rule = b;
      } else {
        content.push(b);
      }
    }
    return { contentBlocks: content, ruleBlock: rule };
  }, [blocks]);

  // Section tag pill (READ / label) removed globally for a cleaner header in both admin and learner views.
  const sectionTag = undefined;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        padding: "32px 24px 100px",
        maxWidth: 760,
        margin: "0 auto",
        width: "100%",
      }}
    >
      <article
        style={{
          width: "100%",
          border: "1px solid var(--line2)",
          background: "var(--s1)",
          borderRadius: 18,
          padding: "24px 22px",
          boxShadow: "0 16px 38px hsl(var(--foreground)/0.08)",
        }}
      >
        <header
          style={{
            borderBottom: "1px solid var(--line2)",
            paddingBottom: 20,
            marginBottom: 28,
          }}
        >
          {sectionTag ? (
            <p
              style={{
                fontFamily: fontApp,
                fontSize: "0.7rem",
                color: "hsl(var(--muted-foreground))",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                marginBottom: 12,
              }}
            >
              {sectionTag}
            </p>
          ) : null}
          <h1
            style={{
              fontFamily: fontApp,
              fontWeight: 800,
              fontSize: "clamp(1.75rem, 4vw, 2.25rem)",
              letterSpacing: "0.02em",
              lineHeight: 1.2,
              color: "hsl(var(--foreground))",
              marginBottom: 0,
            }}
          >
            {title}
          </h1>
          <div
            aria-hidden
            style={{
              width: 56,
              height: 3,
              marginTop: 14,
              background: "var(--blue)",
            }}
          />
        </header>

        {/* Briefing body */}
        <div
          style={{
            fontSize: "0.9375rem",
            lineHeight: 1.85,
            color: "hsl(var(--foreground) / 0.92)",
          }}
        >
          {contentBlocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </div>

        {ruleBlock?.type === "rule" && ruleBlock.content && (
          <DirectiveBlock ruleLabel={ruleBlock.ruleLabel} content={ruleBlock.content} />
        )}
      </article>
    </motion.div>
  );
}

function Block({ block }: { block: ReadBlock }) {
  const gap = 20;

  if (block.type === "paragraph" && block.content) {
    return (
      <p
        style={{
          marginBottom: gap,
          border: "1px solid var(--line2)",
          background: "var(--s2)",
          borderRadius: 12,
          padding: "14px 16px",
        }}
      >
        {block.content}
      </p>
    );
  }

  if (block.type === "steps" && block.steps?.length) {
    return (
      <div style={{ marginTop: gap + 8, marginBottom: gap }}>
        <p
          style={{
            fontFamily: fontApp,
            fontSize: "0.68rem",
            color: "hsl(var(--muted-foreground))",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          Key points
        </p>
        <ul style={{ paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
          {block.steps.map((step, j) => (
            <li
              key={j}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 14,
                fontSize: "0.9375rem",
                lineHeight: 1.7,
                color: "hsl(var(--foreground) / 0.92)",
                border: "1px solid var(--line2)",
                borderLeft: "3px solid var(--blue)",
                background: "var(--s2)",
                borderRadius: 12,
                padding: "12px 14px",
              }}
            >
              <span
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.7rem",
                  color: "hsl(var(--muted-foreground))",
                  flexShrink: 0,
                  minWidth: 22,
                }}
              >
                {String(j + 1).padStart(2, "0")}.
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (block.type === "example_pair" && (block.good || block.bad)) {
    return (
      <div style={{ marginTop: gap + 8, marginBottom: gap }}>
        <p
          style={{
            fontFamily: fontApp,
            fontSize: "0.68rem",
            color: "hsl(var(--muted-foreground))",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          Tactical
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {block.bad && (
            <TacticalCard variant="avoid" text={block.bad} />
          )}
          {block.good && (
            <TacticalCard variant="prefer" text={block.good} />
          )}
        </div>
      </div>
    );
  }

  return null;
}

function TacticalCard({ variant, text }: { variant: "avoid" | "prefer"; text: string }) {
  const isAvoid = variant === "avoid";
  return (
    <div
      style={{
        padding: "16px 18px",
        fontSize: "0.875rem",
        lineHeight: 1.65,
        background: "var(--s2)",
        border: "1px solid var(--line2)",
        borderRadius: 12,
        borderLeft: `3px solid ${isAvoid ? "hsl(var(--destructive))" : "hsl(var(--success))"}`,
      }}
    >
      <p
        style={{
          fontFamily: fontApp,
          fontSize: "0.65rem",
          fontWeight: 600,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          marginBottom: 10,
          color: isAvoid ? "hsl(var(--destructive))" : "hsl(var(--success))",
        }}
      >
        {isAvoid ? "Avoid" : "Prefer"}
      </p>
      <span style={{ color: "hsl(var(--foreground) / 0.92)" }}>{text}</span>
    </div>
  );
}

function DirectiveBlock({ ruleLabel, content }: { ruleLabel?: string; content: string }) {
  const labelText = ruleLabel?.replace(/^\/\/\s*/i, "").trim() || "Directive";
  return (
    <div
      style={{
        marginTop: 32,
        padding: "20px 24px 20px 22px",
        background: "color-mix(in oklab, var(--blue) 8%, var(--s2))",
        border: "1px solid var(--line2)",
        borderLeft: "4px solid var(--blue)",
        borderRadius: 12,
      }}
    >
      <p
        style={{
          fontFamily: fontApp,
          fontSize: "0.62rem",
          color: "hsl(var(--muted-foreground))",
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          marginBottom: 12,
        }}
      >
        Bottom line , {labelText}
      </p>
      <p
        style={{
          fontFamily: fontApp,
          fontWeight: 600,
          fontSize: "1rem",
          letterSpacing: "0.02em",
          lineHeight: 1.5,
          color: "hsl(var(--foreground))",
          margin: 0,
        }}
        dangerouslySetInnerHTML={{ __html: content }}
      />
    </div>
  );
}
