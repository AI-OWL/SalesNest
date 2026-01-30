'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';
import type { ContentBlock } from '@/features/hatch-learning/api';

interface ReadingBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onVisible: () => void;
}

export function ReadingBlock({
  block,
  isCompleted,
  onVisible,
}: ReadingBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hasTriggered = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || hasTriggered.current || isCompleted) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasTriggered.current) {
          hasTriggered.current = true;
          onVisible();
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [onVisible, isCompleted]);

  const content = block.content as Record<string, unknown> | null;
  const htmlContent = content?.html as string | undefined;
  const markdownContent = content?.markdown as string | undefined;
  const textContent = content?.text as string | undefined;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        'relative rounded-xl border bg-card p-6',
        isCompleted ? 'border-success/30' : 'border-border',
      )}
    >
      {/* Completed indicator */}
      {isCompleted && (
        <div className="absolute top-4 right-4">
          <CheckCircle2 className="w-5 h-5 text-success" />
        </div>
      )}

      {/* Title */}
      {block.title && (
        <h3 className="text-lg font-semibold text-foreground mb-4">
          {block.title}
        </h3>
      )}

      {/* Content */}
      {htmlContent ? (
        <div
          className="prose prose-sm max-w-none text-foreground prose-headings:text-foreground prose-p:text-muted-foreground prose-strong:text-foreground prose-a:text-primary"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />
      ) : markdownContent ? (
        <div className="prose prose-sm max-w-none prose-headings:font-bold prose-h2:text-xl prose-h2:mt-6 prose-h2:mb-3 prose-h3:text-lg prose-h3:mt-4 prose-h3:mb-2 prose-p:text-muted-foreground prose-strong:text-foreground prose-strong:font-semibold prose-a:text-primary prose-ul:list-disc prose-ul:pl-5 prose-ol:list-decimal prose-ol:pl-5 prose-li:text-muted-foreground">
          <ReactMarkdown>{markdownContent}</ReactMarkdown>
        </div>
      ) : textContent ? (
        <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
          {textContent}
        </div>
      ) : (
        <div className="text-sm text-muted-foreground italic">
          No content available.
        </div>
      )}
    </motion.div>
  );
}
