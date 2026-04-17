'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  useHatchCourseStore,
  type CourseScaffolding,
} from '@/store/hatchCourseStore';
import { ConversationThread } from './conversation/ConversationThread';
import { CollapsedQACard } from './conversation/CollapsedQACard';
import { ThinkingIndicator } from './conversation/ThinkingIndicator';
import { ActiveQuestion } from './conversation/ActiveQuestion';
import { CreationProgress } from './conversation/CreationProgress';
import { ApprovalFooter } from './conversation/ApprovalFooter';
import { InlineModuleCard, type ScaffoldingModule } from './inline-modules/InlineModuleCard';
import { InlineModuleEditor } from './inline-modules/InlineModuleEditor';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

interface ConversationalWizardProps {
  onComplete?: () => void;
}

export function ConversationalWizard({ onComplete }: ConversationalWizardProps) {
  const paths = useHatchSetupPaths();
  const {
    wizardCourseId,
    wizardQuestion,
    wizardLoading,
    scaffolding,
    course,
    error,
    conversationThread,
    conversationPhase,
    expandedModuleIndex,
    creationSteps,
    generatingContent,
    clearError,
    startWizard,
    submitWizardAnswer,
    forceGenerateScaffolding,
    addThreadMessage,
    setConversationPhase,
    setExpandedModuleIndex,
    updateScaffoldingModule,
    approveAndCreate,
    editWithAi,
    editingWithAi,
  } = useHatchCourseStore();

  const [editedTitle, setEditedTitle] = useState('');
  const [editedDescription, setEditedDescription] = useState('');
  const [started, setStarted] = useState(false);

  // Start wizard on mount
  useEffect(() => {
    if (!started) {
      setStarted(true);
      startWizard();
    }
  }, [started, startWizard]);

  // Add question to thread when it arrives
  useEffect(() => {
    if (wizardQuestion && conversationPhase === 'questioning') {
      const lastMessage = conversationThread[conversationThread.length - 1];
      // Only add if it's a new question (not already in thread)
      if (lastMessage?.type !== 'question' || lastMessage?.question?.question !== wizardQuestion.question) {
        addThreadMessage({ type: 'question', question: wizardQuestion });
      }
    }
  }, [wizardQuestion, conversationPhase, conversationThread, addThreadMessage]);

  // Transition to scaffolding phase when scaffolding arrives
  useEffect(() => {
    if (scaffolding && conversationPhase === 'questioning') {
      setConversationPhase('scaffolding');
      addThreadMessage({ type: 'scaffolding' });
      setEditedTitle(scaffolding.title);
      setEditedDescription(scaffolding.description);
    }
  }, [scaffolding, conversationPhase, setConversationPhase, addThreadMessage]);

  const handleAnswerSubmit = async (answer: string) => {
    // Add answer to thread
    addThreadMessage({ type: 'answer', answer });
    // Add thinking indicator
    addThreadMessage({ type: 'thinking' });
    // Submit to API
    await submitWizardAnswer(answer);
  };

  const handleRegenerate = async () => {
    await forceGenerateScaffolding();
  };

  const handleApprove = async () => {
    const overrides = {
      title: editedTitle !== scaffolding?.title ? editedTitle : undefined,
      description: editedDescription !== scaffolding?.description ? editedDescription : undefined,
    };
    const hasOverrides = overrides.title || overrides.description;
    await approveAndCreate(hasOverrides ? overrides : undefined);
  };

  const handleModuleAiEdit = async (instruction: string, moduleIndex: number) => {
    if (!wizardCourseId) return;
    await editWithAi(wizardCourseId, `For module ${moduleIndex + 1}: ${instruction}`);
  };

  const handleModuleManualEdit = (updates: Partial<ScaffoldingModule>, moduleIndex: number) => {
    updateScaffoldingModule(moduleIndex, updates);
  };

  // Initial loading state
  if (!wizardCourseId && wizardLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Setting up the course wizard...</p>
      </div>
    );
  }

  // Error state (no question yet)
  if (error && !wizardQuestion && conversationPhase === 'questioning') {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <AlertCircle className="w-8 h-8 text-destructive" />
        <p className="text-sm text-destructive">{error}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            clearError();
            startWizard();
          }}
        >
          Try Again
        </Button>
      </div>
    );
  }

  // Filter out thinking indicators for display (replace with actual thinking state)
  const displayThread = conversationThread.filter((msg, idx) => {
    // Remove thinking indicators that are followed by a question or scaffolding
    if (msg.type === 'thinking') {
      const nextMsg = conversationThread[idx + 1];
      if (nextMsg && (nextMsg.type === 'question' || nextMsg.type === 'scaffolding')) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="flex min-h-0 flex-col">
      <ConversationThread className="flex-1 gap-3 pb-4">
        <AnimatePresence mode="popLayout">
          {displayThread.map((message) => {
            if (message.type === 'answer' && message.answer) {
              // Find the previous question for this answer
              const msgIndex = conversationThread.findIndex((m) => m.id === message.id);
              let questionText = 'Question';
              for (let i = msgIndex - 1; i >= 0; i--) {
                if (conversationThread[i].type === 'question') {
                  questionText = conversationThread[i].question?.question || 'Question';
                  break;
                }
              }
              return (
                <CollapsedQACard
                  key={message.id}
                  question={questionText}
                  answer={message.answer}
                />
              );
            }

            if (message.type === 'thinking') {
              return <ThinkingIndicator key={message.id} />;
            }

            return null;
          })}
        </AnimatePresence>

        {/* Error banner */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="app-surface-card flex items-center gap-2 rounded-xl border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
            <button
              onClick={clearError}
              className="ml-auto text-xs underline hover:no-underline"
            >
              Dismiss
            </button>
          </motion.div>
        )}

        {/* Active question (questioning phase) */}
        {conversationPhase === 'questioning' && wizardQuestion && !wizardLoading && (
          <ActiveQuestion
            question={wizardQuestion}
            onSubmit={handleAnswerSubmit}
            loading={wizardLoading}
          />
        )}

        {/* Loading next question — question cleared in store so users see status, not stale copy */}
        {conversationPhase === 'questioning' && wizardLoading && (
          <ThinkingIndicator
            message="Your next question is on the way…"
            submessage="Hang tight — we’re loading the next step of the guided wizard."
          />
        )}

        {/* Scaffolding phase */}
        {conversationPhase === 'scaffolding' && scaffolding && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="app-surface-card space-y-6 rounded-2xl p-4 sm:p-5"
          >
            <div className="space-y-4">
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                className={cn(
                  'w-full text-2xl font-bold bg-transparent text-foreground',
                  'border-b-2 border-transparent px-1 py-1',
                  'focus:border-violet-500/50 focus:outline-none',
                  'transition-colors placeholder:text-muted-foreground'
                )}
                placeholder="Course title"
              />
              <textarea
                value={editedDescription}
                onChange={(e) => setEditedDescription(e.target.value)}
                rows={2}
                className={cn(
                  'w-full text-sm bg-transparent text-muted-foreground',
                  'border rounded-lg border-border px-3 py-2',
                  'resize-none transition-colors placeholder:text-muted-foreground',
                  'focus:border-violet-500/40 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:ring-offset-0',
                )}
                placeholder="Course description"
              />
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Modules ({scaffolding.modules.length})
              </h3>
              {scaffolding.modules.map((module, index) => (
                <InlineModuleCard
                  key={index}
                  module={module}
                  index={index}
                  isExpanded={expandedModuleIndex === index}
                  onToggle={() =>
                    setExpandedModuleIndex(expandedModuleIndex === index ? null : index)
                  }
                >
                  <InlineModuleEditor
                    module={module}
                    moduleIndex={index}
                    onAiEdit={handleModuleAiEdit}
                    onManualEdit={handleModuleManualEdit}
                    aiLoading={editingWithAi}
                  />
                </InlineModuleCard>
              ))}
            </div>
          </motion.div>
        )}

        {/* Creation phase */}
        {conversationPhase === 'creating' && creationSteps.length > 0 && (
          <CreationProgress
            steps={creationSteps}
            currentStepIndex={creationSteps.findIndex((s) => s.status === 'in_progress')}
          />
        )}

        {/* Complete phase */}
        {conversationPhase === 'complete' && course && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="app-surface-card space-y-6 rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-center gap-3 p-4 rounded-xl bg-success/10 border border-success/30">
              <CheckCircle2 className="w-6 h-6 text-success" />
              <div>
                <h3 className="font-semibold text-foreground">Course Created!</h3>
                <p className="text-sm text-muted-foreground">
                  Your course "{course.title}" is ready to be edited and published.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Modules ({course.modules.length})
              </h3>
              {course.modules.map((module, index) => (
                <div
                  key={module.id}
                  className="flex items-center gap-3 p-4 rounded-xl border border-border bg-card"
                >
                  <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-foreground truncate">
                      {module.title}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      {(module.content_blocks ?? []).length} content blocks
                    </p>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-success" />
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <Link href={paths.invite} className="flex-1">
                <Button className="gap-2 w-full">
                  Continue Setup
                  <ExternalLink className="w-4 h-4" />
                </Button>
              </Link>
              <Link href={paths.courseOverview}>
                <Button variant="outline" className="gap-2">
                  View Course Management
                  <ExternalLink className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </motion.div>
        )}
      </ConversationThread>

      {/* Sticky approval footer */}
      {conversationPhase === 'scaffolding' && scaffolding && (
        <ApprovalFooter
          onRegenerate={handleRegenerate}
          onApprove={handleApprove}
          regenerating={wizardLoading}
          approving={generatingContent}
        />
      )}
    </div>
  );
}
