"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion"

// ─── DATA ───────────────────────────────────────────────────────────────────
const testimonials = [
  {
    id: 1,
    quote:
      "SalesNest cut our new hire ramp from 90 days to 38. The AI knows our objections better than most of our reps.",
    author: "Sarah Chen",
    role: "VP Sales",
    company: "Meridian SaaS",
    metric: "52 days faster ramp",
    metricColor: "#2DD4BF",
  },
  {
    id: 2,
    quote:
      "I stopped dreading QBRs. The readiness dashboard tells me which reps need coaching before they touch a live deal.",
    author: "Marcus Williams",
    role: "Sales Director",
    company: "TechPilot",
    metric: "2.1× win rate improvement",
    metricColor: "#A78BFA",
  },
  {
    id: 3,
    quote:
      "Two weeks in, three of our reps said it was the best sales training they'd ever done. It knows our actual product.",
    author: "Priya Nair",
    role: "Head of Revenue Enablement",
    company: "CloudDock",
    metric: "89% rep engagement rate",
    metricColor: "#2DD4BF",
  },
  {
    id: 4,
    quote:
      "The AI coaching notes after each session are frighteningly accurate. We went from scattered Loom videos to a real program.",
    author: "James Gordon",
    role: "CRO",
    company: "Apex Fintech",
    metric: "23pt score gain in 6 weeks",
    metricColor: "#F59E0B",
  },
  {
    id: 5,
    quote:
      "The Company DNA feature ingested 3 years of call recordings and built objection modules we'd never have thought to create.",
    author: "Aisha Patel",
    role: "VP Revenue Operations",
    company: "Hivestack",
    metric: "4 hrs saved per manager weekly",
    metricColor: "#2DD4BF",
  },
  {
    id: 6,
    quote:
      "Competitors quote our features back to us now. Reps rehearsed the positioning 40 times before ever hearing it live.",
    author: "Tom Reeves",
    role: "Enterprise Sales Manager",
    company: "Orion Cloud",
    metric: "68% fewer competitive losses",
    metricColor: "#A78BFA",
  },
]

// ─── EXPO-OUT EASING ─────────────────────────────────────────────────────────
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

// ─── COMPONENT ───────────────────────────────────────────────────────────────
export function SalesNestTestimonial() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── ANIMATION 1: Mouse magnetic parallax on ghost number ──
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)
  const springCfg = { damping: 25, stiffness: 200 }
  const springX = useSpring(mouseX, springCfg)
  const springY = useSpring(mouseY, springCfg)
  const numberX = useTransform(springX, [-400, 400], [-22, 22])
  const numberY = useTransform(springY, [-400, 400], [-11, 11])

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    mouseX.set(e.clientX - (rect.left + rect.width / 2))
    mouseY.set(e.clientY - (rect.top + rect.height / 2))
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  // ── ANIMATION 8: Auto-advance + pause logic ──
  const goNext = useCallback(
    () => setActiveIndex((p) => (p + 1) % testimonials.length),
    [],
  )
  const goPrev = useCallback(
    () => setActiveIndex((p) => (p - 1 + testimonials.length) % testimonials.length),
    [],
  )

  useEffect(() => {
    if (isPaused) return
    const t = setInterval(goNext, 6000)
    return () => clearInterval(t)
  }, [isPaused, goNext])

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") goPrev()
      if (e.key === "ArrowRight") goNext()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [goNext, goPrev])

  const current = testimonials[activeIndex]
  const words = current.quote.split(" ")

  return (
    <section
      className="relative overflow-hidden"
      style={{ background: "#0D1117", padding: "120px 0 140px" }}
    >
      {/* Top gradient — blends from the section above */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 120,
          background: "linear-gradient(to bottom, #0D1117, transparent)",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />

      {/* Ambient teal glow */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "80vw",
          height: "60vh",
          background:
            "radial-gradient(ellipse at center, rgba(45,212,191,0.045) 0%, transparent 68%)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6 md:px-8">

        {/* ── Section header ── */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, ease: EASE }}
          style={{ textAlign: "center", marginBottom: 64 }}
        >
          <span
            style={{
              display: "block",
              fontSize: 11,
              fontFamily: "monospace",
              fontWeight: 500,
              letterSpacing: "0.28em",
              textTransform: "uppercase",
              color: "#2DD4BF",
              marginBottom: 14,
            }}
          >
            Social proof
          </span>
          <h2
            style={{
              fontSize: "clamp(2rem, 4.5vw, 3rem)",
              fontWeight: 700,
              letterSpacing: "-0.035em",
              lineHeight: 1.06,
              color: "#FFFFFF",
              margin: "0 0 16px",
            }}
          >
            Trusted by teams who close
          </h2>
          <p
            style={{
              fontSize: 16,
              color: "#64748B",
              maxWidth: 480,
              margin: "0 auto",
              lineHeight: 1.7,
            }}
          >
            Revenue leaders at fast-growing SaaS companies use SalesNest to
            build teams that never stop improving.
          </p>
        </motion.div>

        {/* ── Main carousel ── */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.9, delay: 0.2 }}
        >
          <div
            ref={containerRef}
            style={{ position: "relative", width: "100%" }}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => {
              handleMouseLeave()
              // Resume auto-advance after 2s cooldown
              if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
              resumeTimerRef.current = setTimeout(() => setIsPaused(false), 2000)
            }}
            onMouseEnter={() => {
              if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
              setIsPaused(true)
            }}
          >

            {/* ── ANIMATION 1: Ghost oversized index number ── */}
            <motion.div
              aria-hidden
              style={{
                x: numberX,
                y: numberY,
                position: "absolute",
                left: -48,
                top: "50%",
                translateY: "-50%",
                fontSize: "clamp(12rem, 28vw, 26rem)",
                fontWeight: 800,
                color: "rgba(255,255,255,0.024)",
                letterSpacing: "-0.05em",
                lineHeight: 1,
                zIndex: 0,
                pointerEvents: "none",
                userSelect: "none",
              }}
            >
              <AnimatePresence mode="wait">
                <motion.span
                  key={activeIndex}
                  initial={{ opacity: 0, scale: 0.8, filter: "blur(14px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 1.12, filter: "blur(14px)" }}
                  transition={{ duration: 0.55, ease: EASE }}
                  style={{ display: "block" }}
                >
                  {String(activeIndex + 1).padStart(2, "0")}
                </motion.span>
              </AnimatePresence>
            </motion.div>

            {/* ── Main layout: left col + right content ── */}
            <div style={{ position: "relative", display: "flex", zIndex: 1 }}>

              {/* LEFT: vertical label + progress line */}
              <div
                className="hidden md:flex"
                style={{
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingRight: 48,
                  borderRight: "1px solid rgba(255,255,255,0.08)",
                  flexShrink: 0,
                }}
              >
                {/* Rotated "Testimonials" label */}
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.5, duration: 0.6 }}
                  style={{
                    writingMode: "vertical-rl",
                    textOrientation: "mixed",
                    fontSize: 10,
                    fontFamily: "monospace",
                    fontWeight: 500,
                    letterSpacing: "0.22em",
                    textTransform: "uppercase",
                    color: "#2DD4BF",
                  }}
                >
                  Testimonials
                </motion.span>

                {/* ── ANIMATION 5: Vertical progress line ── */}
                <div
                  style={{
                    position: "relative",
                    marginTop: 28,
                    height: 128,
                    width: 1,
                    background: "rgba(255,255,255,0.08)",
                  }}
                >
                  <motion.div
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      background: "#2DD4BF",
                      transformOrigin: "top",
                    }}
                    animate={{
                      height: `${((activeIndex + 1) / testimonials.length) * 100}%`,
                    }}
                    transition={{ duration: 0.5, ease: EASE }}
                  />
                </div>

                {/* Count */}
                <div
                  style={{
                    marginTop: 12,
                    fontSize: 11,
                    fontFamily: "monospace",
                    color: "#475569",
                  }}
                >
                  {String(activeIndex + 1).padStart(2, "0")}/
                  {String(testimonials.length).padStart(2, "0")}
                </div>
              </div>

              {/* RIGHT: main content */}
              <div
                style={{
                  flex: 1,
                  paddingLeft: 0,
                  paddingTop: 40,
                  paddingBottom: 40,
                }}
                className="md:pl-12"
              >
                {/* ── ANIMATION 3: Company badge ── */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`badge-${activeIndex}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.4, ease: EASE }}
                    style={{ marginBottom: 32 }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 11,
                        fontFamily: "monospace",
                        color: "#64748B",
                        border: "1px solid rgba(255,255,255,0.08)",
                        background: "rgba(255,255,255,0.03)",
                        borderRadius: 999,
                        padding: "5px 14px",
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: current.metricColor,
                          display: "inline-block",
                          flexShrink: 0,
                        }}
                      />
                      {current.company}
                    </span>
                  </motion.div>
                </AnimatePresence>

                {/* ── ANIMATION 2: Word-by-word quote reveal ── */}
                <div style={{ position: "relative", minHeight: 180, marginBottom: 40 }}>
                  <AnimatePresence mode="wait">
                    <motion.blockquote
                      key={`quote-${activeIndex}`}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      style={{
                        fontSize: "clamp(1.5rem, 3.2vw, 2.6rem)",
                        fontWeight: 300,
                        lineHeight: 1.25,
                        letterSpacing: "-0.02em",
                        color: "#FFFFFF",
                        margin: 0,
                        // textShadow glow on the full quote
                        textShadow: "0 0 80px rgba(45,212,191,0.07)",
                        // perspective required so rotateX is visible in 3D
                        perspective: "900px",
                        transformStyle: "preserve-3d",
                      }}
                    >
                      {/* Opening quote mark */}
                      <motion.span
                        variants={{
                          hidden: { opacity: 0, y: 16 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            transition: { duration: 0.4, ease: EASE },
                          },
                          exit: { opacity: 0 },
                        }}
                        style={{
                          display: "inline-block",
                          color: "#2DD4BF",
                          fontSize: "1.4em",
                          lineHeight: 0.8,
                          verticalAlign: "top",
                          marginTop: "0.08em",
                          marginRight: 4,
                        }}
                      >
                        &ldquo;
                      </motion.span>

                      {/* Each word flips up individually */}
                      {words.map((word, i) => (
                        <motion.span
                          key={`${activeIndex}-w${i}`}
                          variants={{
                            hidden: { opacity: 0, y: 22, rotateX: 90 },
                            visible: {
                              opacity: 1,
                              y: 0,
                              rotateX: 0,
                              transition: {
                                duration: 0.52,
                                delay: i * 0.045,
                                ease: EASE,
                              },
                            },
                            exit: {
                              opacity: 0,
                              y: -10,
                              transition: {
                                duration: 0.2,
                                delay: i * 0.018,
                              },
                            },
                          }}
                          style={{
                            display: "inline-block",
                            marginRight: "0.28em",
                            transformStyle: "preserve-3d",
                          }}
                        >
                          {word}
                        </motion.span>
                      ))}

                      {/* Closing quote mark */}
                      <motion.span
                        variants={{
                          hidden: { opacity: 0 },
                          visible: {
                            opacity: 1,
                            transition: {
                              duration: 0.4,
                              delay: words.length * 0.045,
                            },
                          },
                          exit: { opacity: 0 },
                        }}
                        style={{
                          display: "inline-block",
                          color: "#2DD4BF",
                        }}
                      >
                        &rdquo;
                      </motion.span>
                    </motion.blockquote>
                  </AnimatePresence>
                </div>

                {/* ── Bottom row: author + metric + nav ── */}
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    gap: 24,
                  }}
                >
                  {/* ── ANIMATION 4: Author details ── */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`author-${activeIndex}`}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -16 }}
                      transition={{ duration: 0.4, delay: 0.2, ease: EASE }}
                      style={{ display: "flex", flexDirection: "column", gap: 16 }}
                    >
                      {/* Line + name/role */}
                      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        {/* Animated teal horizontal rule — scaleX 0 → 1 */}
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.6, delay: 0.35, ease: EASE }}
                          style={{
                            width: 32,
                            height: 1,
                            background: "#2DD4BF",
                            transformOrigin: "left",
                            flexShrink: 0,
                          }}
                        />
                        <div>
                          <p
                            style={{
                              fontSize: 15,
                              fontWeight: 600,
                              color: "#FFFFFF",
                              margin: "0 0 3px",
                            }}
                          >
                            {current.author}
                          </p>
                          <p style={{ fontSize: 13, color: "#64748B", margin: 0 }}>
                            {current.role} · {current.company}
                          </p>
                        </div>
                      </div>

                      {/* Metric chip — per-testimonial colour */}
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          fontSize: 11,
                          fontFamily: "monospace",
                          fontWeight: 500,
                          padding: "5px 14px",
                          borderRadius: 999,
                          alignSelf: "flex-start",
                          // hex + "15" = 8% opacity for the fill
                          background: `${current.metricColor}18`,
                          border: `1px solid ${current.metricColor}35`,
                          color: current.metricColor,
                        }}
                      >
                        {/* Mini upward trend arrow */}
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path
                            d="M1 7.5L4 4.5L6.5 6.5L9.5 2"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        {current.metric}
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  {/* ── Navigation: dots + prev/next ── */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>

                    {/* Pill dots */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginRight: 8 }}>
                      {testimonials.map((_, i) => (
                        <button
                          key={i}
                          aria-label={`Go to testimonial ${i + 1}`}
                          onClick={() => setActiveIndex(i)}
                          style={{
                            width: i === activeIndex ? 22 : 6,
                            height: 6,
                            borderRadius: 999,
                            border: "none",
                            cursor: "pointer",
                            background:
                              i === activeIndex
                                ? "#2DD4BF"
                                : "rgba(255,255,255,0.15)",
                            transition: "width 0.35s ease, background 0.3s ease",
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>

                    {/* ── ANIMATION 7: Prev button with fill sweep ── */}
                    <motion.button
                      aria-label="Previous testimonial"
                      onClick={goPrev}
                      whileTap={{ scale: 0.92 }}
                      whileHover="hover"
                      initial="initial"
                      style={{
                        position: "relative",
                        width: 48,
                        height: 48,
                        borderRadius: "50%",
                        border: "1px solid rgba(255,255,255,0.12)",
                        background: "transparent",
                        cursor: "pointer",
                        overflow: "hidden",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {/* Teal fill sweeps from left on hover */}
                      <motion.div
                        aria-hidden
                        variants={{
                          initial: { x: "-100%" },
                          hover: {
                            x: "0%",
                            transition: { duration: 0.28, ease: EASE },
                          },
                        }}
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "#2DD4BF",
                          borderRadius: "50%",
                        }}
                      />
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        style={{
                          position: "relative",
                          zIndex: 1,
                          color: "rgba(255,255,255,0.7)",
                        }}
                      >
                        <path
                          d="M10 12L6 8L10 4"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </motion.button>

                    {/* ── ANIMATION 7: Next button with fill sweep ── */}
                    <motion.button
                      aria-label="Next testimonial"
                      onClick={goNext}
                      whileTap={{ scale: 0.92 }}
                      whileHover="hover"
                      initial="initial"
                      style={{
                        position: "relative",
                        width: 48,
                        height: 48,
                        borderRadius: "50%",
                        border: "1px solid rgba(255,255,255,0.12)",
                        background: "transparent",
                        cursor: "pointer",
                        overflow: "hidden",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {/* Teal fill sweeps from right on hover */}
                      <motion.div
                        aria-hidden
                        variants={{
                          initial: { x: "100%" },
                          hover: {
                            x: "0%",
                            transition: { duration: 0.28, ease: EASE },
                          },
                        }}
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "#2DD4BF",
                          borderRadius: "50%",
                        }}
                      />
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        style={{
                          position: "relative",
                          zIndex: 1,
                          color: "rgba(255,255,255,0.7)",
                        }}
                      >
                        <path
                          d="M6 4L10 8L6 12"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </motion.button>

                  </div>
                </div>
              </div>
            </div>

            {/* ── ANIMATION 6: Bottom scrolling company ticker ── */}
            <div
              aria-hidden
              style={{ position: "relative", marginTop: 80, overflow: "hidden", opacity: 0.06 }}
            >
              <motion.div
                style={{
                  display: "flex",
                  whiteSpace: "nowrap",
                  fontSize: "clamp(2.2rem, 7vw, 4.5rem)",
                  fontWeight: 800,
                  letterSpacing: "-0.04em",
                  color: "#FFFFFF",
                }}
                animate={{ x: [0, -1200] }}
                transition={{
                  duration: 22,
                  repeat: Infinity,
                  ease: "linear",
                  repeatType: "loop",
                }}
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <span key={i} style={{ marginRight: 48 }}>
                    {testimonials.map((t) => t.company).join(" · ")} ·
                  </span>
                ))}
              </motion.div>
            </div>

          </div>
        </motion.div>
      </div>

      {/* Bottom gradient — blends into pricing section below */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 120,
          background: "linear-gradient(to top, #0D1117, transparent)",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />
    </section>
  )
}
