"use client";

import { useState, useCallback, useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useHatchLearnTheme } from "@/app/hatch/learn/HatchLearnThemeContext";
import { LessonShell } from "./components/LessonShell";
import { ScreenContent } from "./screens/ScreenContent";
import type { ModuleFlowConfig, Screen } from "./screenFlowTypes";

export interface ScreenFlowRendererProps {
  flow: ModuleFlowConfig;
  onBack: () => void;
  onCompleteModule: () => void;
}

export function ScreenFlowRenderer({
  flow,
  onBack,
  onCompleteModule,
}: ScreenFlowRendererProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stepComplete, setStepComplete] = useState(false);
  const [successFlash, setSuccessFlash] = useState(false);
  const [failFlash, setFailFlash] = useState(false);

  const screens = flow.screens;
  const total = screens.length;
  const screen = screens[currentIndex];
  const isCompleteScreen = screen?.type === "complete";
  const isReadScreen = screen?.type === "read";
  const isIntroScreen = screen?.type === "intro";
  const canContinue =
    stepComplete || isCompleteScreen || isIntroScreen || (isReadScreen && currentIndex > 0);

  const handleStepComplete = useCallback(() => {
    setStepComplete(true);
    // No green bar / celebrations for read or intro blocks — only for activities/quizzes
    if (screen?.type !== "read" && screen?.type !== "intro") {
      setSuccessFlash(true);
      setFailFlash(false);
    }
  }, [screen?.type]);

  const handleWrong = useCallback(() => {
    setFailFlash(true);
    setSuccessFlash(false);
  }, []);

  const handleContinue = useCallback(() => {
    setSuccessFlash(false);
    if (currentIndex >= total - 1) {
      onCompleteModule();
      return;
    }
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
  }, [currentIndex, total, onCompleteModule]);

  // Clear success flash after 2.5s so bar returns to normal
  useEffect(() => {
    if (!successFlash) return;
    const t = setTimeout(() => setSuccessFlash(false), 2500);
    return () => clearTimeout(t);
  }, [successFlash]);

  // Clear fail flash after 2.5s so bar returns to normal
  useEffect(() => {
    if (!failFlash) return;
    const t = setTimeout(() => setFailFlash(false), 2500);
    return () => clearTimeout(t);
  }, [failFlash]);

  const handleStepBack = useCallback(() => {
    if (currentIndex <= 0) return;
    setCurrentIndex((i) => i - 1);
    setStepComplete(false);
  }, [currentIndex]);

  const screenTitle = getScreenTitle(screen);
  const { darkMode, toggleDarkMode } = useHatchLearnTheme();
  const themeToggle = (
    <button
      type="button"
      onClick={toggleDarkMode}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-muted transition-colors"
      aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
    >
      {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );

  return (
    <LessonShell
      currentIndex={currentIndex}
      totalScreens={total}
      screenTitle={screenTitle}
      onBack={onBack}
      onContinue={handleContinue}
      onStepBack={currentIndex > 0 ? handleStepBack : undefined}
      continueDisabled={!canContinue}
      showBackButton={currentIndex > 0}
      hideFooter={isIntroScreen}
      successFlash={successFlash}
      failFlash={failFlash}
      topBarRightAction={themeToggle}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2 }}
          className={isIntroScreen ? "w-full min-h-0 flex flex-col flex-1" : "w-full min-h-0 flex flex-col"}
        >
          {screen && (
            <ScreenContent
              screen={screen}
              onStepComplete={handleStepComplete}
              onWrong={handleWrong}
              onEnterBuilding={isIntroScreen ? handleContinue : undefined}
              onContinue={isCompleteScreen ? handleContinue : undefined}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </LessonShell>
  );
}

function getScreenTitle(screen: Screen | undefined): string | undefined {
  if (!screen) return undefined;
  if (screen.type === "intro") return screen.payload.title;
  if (screen.type === "read") return screen.payload.title;
  if (screen.type === "quiz") return "Quiz";
  if (screen.type === "complete") return "Complete";
  if (screen.type === "activity_qualification_funnel") return "Qualification Funnel";
  if (screen.type === "activity_linkedin_autopsy") return "LinkedIn profile";
  if (screen.type === "activity_discovery_call_scanner") return "Discovery Call Scanner";
  if ("payload" in screen && screen.payload && typeof screen.payload === "object" && "title" in screen.payload) {
    return (screen.payload as { title?: string }).title;
  }
  return undefined;
}
