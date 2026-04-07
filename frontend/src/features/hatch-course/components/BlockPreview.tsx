import { useMemo, useState, useEffect, useRef } from 'react';
import type { Block } from '@/features/hatch-course-rooms/types';
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent';
import { useHatchCourseStore } from '@/store/hatchCourseStore';

const noop = () => {};

type EditableBlockMeta = {
  moduleId: string;
  blockId: string;
  blockType: string;
  content: Record<string, unknown> | null;
};

/** Preview a block using the new screen UI (ScreenContent). */
export function BlockPreview({
  block,
  editable,
  isEditing = false,
}: {
  block: Block;
  editable?: EditableBlockMeta;
  isEditing?: boolean;
}) {
  if (
    editable &&
    isEditing &&
    (block.type === 'read' || block.type === 'read_personality_types' || block.type === 'quiz')
  ) {
    return (
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {block.type === 'read' || block.type === 'read_personality_types' ? (
          <InlineEditableRead block={block} meta={editable} />
        ) : (
          <InlineEditableQuiz block={block} meta={editable} />
        )}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
      <ScreenContent screen={block} onStepComplete={noop} onWrong={noop} variant="admin" />
    </div>
  );
}

function InlineEditableRead({ block, meta }: { block: Block; meta: EditableBlockMeta }) {
  const { updateContentBlock, saving } = useHatchCourseStore();
  const payload = (block as any).payload as Record<string, any>;
  const initialTitle = typeof payload?.title === 'string' ? payload.title : '';
  const initialBody = (() => {
    const blocks = Array.isArray(payload?.blocks) ? payload.blocks : [];
    const first = blocks[0];
    return first && typeof first.content === 'string' ? first.content : '';
  })();

  const [editing, setEditing] = useState<'title' | 'body' | null>(null);
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const canSave = useMemo(
    () => meta.blockType === 'read' || meta.blockType === 'read_personality_types',
    [meta.blockType],
  );

  const save = async () => {
    if (!canSave) return;
    await updateContentBlock(meta.moduleId, meta.blockId, {
      block_type: meta.blockType,
      content: {
        ...(meta.content ?? {}),
        title: title.trim(),
        blocks: [{ type: 'paragraph', content: body }],
      },
    });
    setEditing(null);
  };

  useEffect(() => {
    if (editing === 'title') titleRef.current?.focus();
    if (editing === 'body') bodyRef.current?.focus();
  }, [editing]);

  return (
    <div className="p-5">
      <div className="border-b border-border pb-4 mb-5">
        <h1
          ref={titleRef}
          contentEditable={editing === 'title'}
          suppressContentEditableWarning
          onClick={() => setEditing('title')}
          onInput={(e) => setTitle((e.currentTarget.textContent ?? '').trimStart())}
          onBlur={() => { if (editing === 'title') save(); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(null);
            }
          }}
          className={`w-full text-left font-extrabold tracking-wide text-foreground ${
            editing === 'title' ? 'rounded-lg border border-primary/40 bg-background/70 px-3 py-2 outline-none ring-2 ring-primary/10' : 'hover:underline underline-offset-4'
          }`}
          style={{ fontFamily: 'var(--font-app)', fontSize: 'clamp(1.75rem, 4vw, 2.25rem)', lineHeight: 1.2 }}
          title="Click to edit title"
        >
          {title || 'Untitled'}
        </h1>
        <div aria-hidden className="mt-3 h-[3px] w-14 bg-border" />
      </div>

      <div
        ref={bodyRef}
        contentEditable={editing === 'body'}
        suppressContentEditableWarning
        onClick={() => setEditing('body')}
        onInput={(e) => setBody(e.currentTarget.textContent ?? '')}
        onBlur={() => { if (editing === 'body') save(); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(null);
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
        className={`text-[15px] leading-[1.85] text-foreground/90 ${
          editing === 'body'
            ? 'rounded-lg border border-primary/30 bg-background/60 px-3 py-2 outline-none ring-2 ring-primary/10'
            : 'hover:bg-muted/20 rounded-lg p-2 -m-2 transition-colors cursor-text'
        }`}
        title="Click to edit body"
      >
        {body || 'Click to add body text…'}
      </div>

      {saving ? (
        <div className="mt-3 text-xs text-muted-foreground">Saving…</div>
      ) : null}
    </div>
  );
}

function InlineEditableQuiz({ block, meta }: { block: Block; meta: EditableBlockMeta }) {
  const { updateContentBlock, saving } = useHatchCourseStore();
  const payload = (block as any).payload as Record<string, any>;
  const initialQuestion = typeof payload?.question === 'string' ? payload.question : '';
  const initialOptions = Array.isArray(payload?.options) ? payload.options : [];
  const normalizedOptions = (initialOptions as any[]).slice(0, 4).map((o) => (typeof o === 'string' ? o : (o?.text as string) ?? ''));
  while (normalizedOptions.length < 4) normalizedOptions.push('');
  const initialCorrect = typeof payload?.correctIndex === 'number' ? payload.correctIndex : 0;
  const initialRight = typeof payload?.feedbackRight === 'string' ? payload.feedbackRight : '';
  const initialWrong = typeof payload?.feedbackWrong === 'string' ? payload.feedbackWrong : '';

  const [editing, setEditing] = useState<'question' | 'options' | 'feedback' | null>(null);
  const [question, setQuestion] = useState(initialQuestion);
  const [options, setOptions] = useState<string[]>(normalizedOptions);
  const [correctIndex, setCorrectIndex] = useState<number>(Math.min(3, Math.max(0, initialCorrect)));
  const [feedbackRight, setFeedbackRight] = useState(initialRight);
  const [feedbackWrong, setFeedbackWrong] = useState(initialWrong);
  const questionRef = useRef<HTMLHeadingElement | null>(null);

  const save = async () => {
    await updateContentBlock(meta.moduleId, meta.blockId, {
      block_type: meta.blockType,
      content: {
        ...(meta.content ?? {}),
        question: question.trim(),
        options,
        correctIndex,
        feedbackRight,
        feedbackWrong,
      },
    });
    setEditing(null);
  };

  useEffect(() => {
    if (editing === 'question') questionRef.current?.focus();
  }, [editing]);

  return (
    <div className="p-5">
      {/* Question */}
      <h2
        ref={questionRef}
        contentEditable={editing === 'question'}
        suppressContentEditableWarning
        onClick={() => setEditing('question')}
        onInput={(e) => setQuestion((e.currentTarget.textContent ?? '').trimStart())}
        onBlur={() => { if (editing === 'question') save(); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(null);
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        }}
        className={`w-full text-center font-extrabold uppercase tracking-wide text-foreground ${
          editing === 'question' ? 'rounded-lg border border-primary/40 bg-background/70 px-3 py-2 outline-none ring-2 ring-primary/10' : 'hover:underline underline-offset-4'
        }`}
        style={{ fontFamily: 'var(--font-app)', fontSize: 'clamp(1.1rem, 3vw, 1.25rem)', lineHeight: 1.2 }}
        title="Click to edit question"
      >
        {question || 'Click to add question…'}
      </h2>

      {/* Options */}
      <div className="mt-5 space-y-2">
        {options.map((opt, idx) => {
          const letter = String.fromCharCode(65 + idx);
          const isCorrect = idx === correctIndex;
          return (
            <div key={idx} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrectIndex(idx)}
                className={`h-7 w-7 rounded-lg border text-xs font-bold ${isCorrect ? 'border-success text-success bg-success/10' : 'border-border text-muted-foreground bg-muted/30'}`}
                title="Set as correct option"
              >
                {letter}
              </button>
              <div
                contentEditable={editing === 'options'}
                suppressContentEditableWarning
                onClick={() => setEditing('options')}
                onInput={(e) =>
                  setOptions((prev) =>
                    prev.map((p, i) => (i === idx ? (e.currentTarget.textContent ?? '') : p)),
                  )
                }
                onBlur={() => { if (editing === 'options') save(); }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditing(null);
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    save();
                  }
                }}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm text-foreground ${
                  editing === 'options'
                    ? 'border-primary/40 bg-background/70 outline-none ring-2 ring-primary/10'
                    : 'border-border bg-card hover:bg-muted/20 transition-colors cursor-text'
                }`}
                title="Click to edit option"
              >
                {opt || 'Click to edit…'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Feedback */}
      <div className="mt-5 grid grid-cols-1 gap-3">
        {editing === 'feedback' ? (
          <>
            <textarea
              autoFocus
              value={feedbackWrong}
              onChange={(e) => setFeedbackWrong(e.target.value)}
              onBlur={save}
              rows={2}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y"
              placeholder="Why it's wrong"
            />
            <textarea
              value={feedbackRight}
              onChange={(e) => setFeedbackRight(e.target.value)}
              onBlur={save}
              rows={2}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y"
              placeholder="Why it's correct"
            />
          </>
        ) : (
          <button
            type="button"
            onClick={() => setEditing('feedback')}
            className="w-full text-left rounded-lg border border-border bg-muted/10 px-3 py-2 text-xs text-muted-foreground hover:bg-muted/20 transition-colors"
            title="Click to edit feedback"
          >
            <div className="font-semibold text-foreground mb-1">Feedback</div>
            <div className="line-clamp-2">
              {feedbackWrong || feedbackRight
                ? `${feedbackWrong ? `Wrong: ${feedbackWrong}` : ''}${feedbackRight ? `  |  Right: ${feedbackRight}` : ''}`
                : 'Click to add why it’s wrong / why it’s correct…'}
            </div>
          </button>
        )}
      </div>

      {saving ? (
        <div className="mt-3 text-xs text-muted-foreground">Saving…</div>
      ) : null}
    </div>
  );
}
