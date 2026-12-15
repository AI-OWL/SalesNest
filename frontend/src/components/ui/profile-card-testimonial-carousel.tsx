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
          "flex h-16 w-16 items-center justify-center rounded-full border border-white/60 bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] text-white shadow-[0_14px_34px_-6px_rgba(79,158,228,0.75)] transition-transform duration-300 hover:scale-105",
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
      <span className="rounded-full bg-white/90 px-3.5 py-1 text-sn-xs font-medium tracking-wide text-[#020202] shadow-sm backdrop-blur-sm">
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
        <div className="relative h-[min(42dvh,380px)] w-[min(42dvh,380px)] flex-shrink-0 overflow-hidden rounded-[28px] border border-black/[0.06] bg-[#EEF2F9] shadow-[0_24px_60px_-24px_rgba(34,70,212,0.16)] lg:h-[min(48dvh,430px)] lg:w-[min(48dvh,430px)]">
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

        <div className="z-10 ml-[-64px] max-w-xl flex-1 rounded-[32px] border border-black/[0.055] bg-white p-8 shadow-[0_28px_68px_-28px_rgba(34,70,212,0.16)] lg:p-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <span
                className={cn(
                  "mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.72rem] font-medium",
                  speaking
                    ? "bg-[#D8F79A] text-[#1A260D]"
                    : "bg-[#EEF5FF] text-[#2246D4]",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    speaking ? "bg-[#1A260D]" : "bg-[#4F9EE4]",
                  )}
                  aria-hidden
                />
                {speaking ? "Live story" : ready ? "Tap photo to hear" : "Customer story"}
              </span>
              <h2 className="mb-1.5 font-display text-2xl font-semibold tracking-tight text-[#020202]">
                {current.name}
              </h2>
              <p className="mb-5 text-sm font-medium text-[#8E8F98]">
                {current.title}
              </p>
              <p className="text-[0.98rem] leading-relaxed text-[#5F6063]">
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

      <div className="mt-8 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => goTo(currentIndex - 1)}
          aria-label="Previous testimonial"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-black/[0.07] bg-white text-[#5F6063] shadow-[0_8px_22px_-12px_rgba(34,70,212,0.16)] transition-colors hover:border-[#4F9EE4]/40 hover:text-[#020202]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          {testimonials.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(index)}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                index === currentIndex ? "w-7 bg-[#4F9EE4]" : "w-2 bg-[#D0D5E2] hover:bg-[#9BA5BC]",
              )}
              aria-label={`Go to testimonial ${index + 1}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => goTo(currentIndex + 1)}
          aria-label="Next testimonial"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-black/[0.07] bg-white text-[#5F6063] shadow-[0_8px_22px_-12px_rgba(34,70,212,0.16)] transition-colors hover:border-[#4F9EE4]/40 hover:text-[#020202]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
