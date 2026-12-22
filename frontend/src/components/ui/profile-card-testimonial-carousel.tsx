"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, Loader2, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  LANDING_TESTIMONIALS,
  type LandingTestimonial,
} from "@/content/landingTestimonials";
import {
  hasLandingTtsCache,
  playLandingTts,
  prefetchLandingTts,
  stopLandingTts,
} from "@/lib/landingTts";

export interface TestimonialCarouselProps {
  className?: string;
  testimonials?: LandingTestimonial[];
}

function voicePath(id: string) {
  return `/api/landing/testimonial-voice/${id}?v=story2`;
}

function PlayOverlay({
  speaking,
  warming,
  name,
  onToggle,
}: {
  speaking: boolean;
  warming: boolean;
  name: string;
  onToggle: () => void;
}) {
  const first = name.split(" ")[0];
  const label = speaking ? "Playing" : warming ? "Cueing" : "Hear the story";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={speaking ? `Pause ${first}` : `Play ${first}'s story`}
      className={cn(
        "absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 transition-colors",
        speaking ? "bg-black/15 hover:bg-black/25" : "bg-black/30 hover:bg-black/40",
      )}
    >
      <span
        className={cn(
          "flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white shadow-[0_0_32px_rgba(79,142,247,0.35)] backdrop-blur-sm",
          !speaking && !warming && "animate-pulse",
        )}
      >
        {warming ? (
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
        ) : speaking ? (
          <Pause className="h-7 w-7" aria-hidden />
        ) : (
          <Play className="h-7 w-7 translate-x-0.5" aria-hidden />
        )}
      </span>
      <span className="rounded-full bg-black/50 px-3 py-1 text-sn-xs font-semibold tracking-wide text-white/90 backdrop-blur-sm">
        {label}
      </span>
    </button>
  );
}

export function TestimonialCarousel({
  className,
  testimonials = LANDING_TESTIMONIALS,
}: TestimonialCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [warming, setWarming] = useState(false);
  const [readyTick, setReadyTick] = useState(0);
  const current = testimonials[currentIndex];
  const currentRef = useRef(current);
  currentRef.current = current;

  useEffect(() => {
    let cancelled = false;
    testimonials.forEach((item) => {
      void prefetchLandingTts(voicePath(item.id)).then(() => {
        if (!cancelled) setReadyTick((n) => n + 1);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [testimonials]);

  const stop = useCallback(() => {
    stopLandingTts();
    setSpeaking(false);
    setWarming(false);
  }, []);

  const speak = useCallback(async (item: LandingTestimonial) => {
    const path = voicePath(item.id);
    setSpeaking(true);
    setWarming(!hasLandingTtsCache(path));
    try {
      await prefetchLandingTts(path);
      if (currentRef.current.id !== item.id) return;
      setWarming(false);
      const audio = await playLandingTts(path);
      audio.addEventListener("ended", () => setSpeaking(false), { once: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setSpeaking(false);
      setWarming(false);
    }
  }, []);

  useEffect(() => () => stopLandingTts(), []);

  const togglePlay = () => {
    if (speaking || warming) stop();
    else void speak(current);
  };

  const goTo = (index: number) => {
    const next = (index + testimonials.length) % testimonials.length;
    setCurrentIndex(next);
    stop();
  };

  const ready = readyTick >= 0 && hasLandingTtsCache(voicePath(current.id));

  return (
    <div className={cn("mx-auto w-full max-w-5xl px-4", className)}>
      <div className="relative hidden items-center md:flex">
        <div className="relative h-[min(42dvh,380px)] w-[min(42dvh,380px)] flex-shrink-0 overflow-hidden rounded-3xl bg-[#10141c] ring-1 ring-[#4f8ef7]/25 lg:h-[min(48dvh,440px)] lg:w-[min(48dvh,440px)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.imageUrl}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: "easeInOut" }}
              className="h-full w-full"
            >
              <Image
                src={current.imageUrl}
                alt={current.name}
                width={470}
                height={470}
                className="h-full w-full object-cover"
                draggable={false}
                priority
              />
            </motion.div>
          </AnimatePresence>
          <PlayOverlay
            speaking={speaking}
            warming={warming}
            name={current.name}
            onToggle={togglePlay}
          />
        </div>

        <div className="z-10 ml-[-72px] max-w-xl flex-1 rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-8 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.65),0_0_0_1px_rgba(79,142,247,0.12)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35, ease: "easeInOut" }}
            >
              <p className="mb-3 font-mono text-sn-xs font-medium uppercase tracking-[0.28em] text-[#4f8ef7]">
                {speaking ? "Live story" : ready ? "Tap photo to hear" : "Customer story"}
              </p>
              <h2 className="mb-1.5 font-display text-2xl font-bold tracking-tight text-[color:var(--text)]">
                {current.name}
              </h2>
              <p className="mb-6 text-sm font-medium text-[color:var(--text-40)]">
                {current.title}
              </p>
              <p className="text-base leading-relaxed text-[color:var(--text-60)]">
                {current.description}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="mx-auto max-w-sm text-center md:hidden">
        <div className="relative mx-auto mb-4 aspect-square w-full max-h-[34dvh] max-w-sm overflow-hidden rounded-3xl bg-[#10141c] ring-1 ring-[#4f8ef7]/25">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.imageUrl}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: "easeInOut" }}
              className="h-full w-full"
            >
              <Image
                src={current.imageUrl}
                alt={current.name}
                width={400}
                height={400}
                className="h-full w-full object-cover"
                draggable={false}
                priority
              />
            </motion.div>
          </AnimatePresence>
          <PlayOverlay
            speaking={speaking}
            warming={warming}
            name={current.name}
            onToggle={togglePlay}
          />
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
          >
            <h2 className="mb-1 font-display text-xl font-bold text-[color:var(--text)]">
              {current.name}
            </h2>
            <p className="mb-4 text-sm font-medium text-[color:var(--text-40)]">
              {current.title}
            </p>
            <p className="text-sm leading-relaxed text-[color:var(--text-60)]">
              {current.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-8 flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={() => goTo(currentIndex - 1)}
          aria-label="Previous testimonial"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--text)] shadow-md transition-colors hover:border-[#4f8ef7]/40 hover:bg-[#4f8ef7]/10"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <div className="flex gap-2">
          {testimonials.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(index)}
              className={cn(
                "h-3 w-3 rounded-full transition-colors",
                index === currentIndex ? "bg-[#4f8ef7]" : "bg-[color:var(--text-40)]/40",
              )}
              aria-label={`Go to testimonial ${index + 1}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => goTo(currentIndex + 1)}
          aria-label="Next testimonial"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--text)] shadow-md transition-colors hover:border-[#4f8ef7]/40 hover:bg-[#4f8ef7]/10"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
