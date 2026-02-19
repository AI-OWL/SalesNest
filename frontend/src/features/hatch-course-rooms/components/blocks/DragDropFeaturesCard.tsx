'use client';

import { useState, useCallback } from 'react';
import { motion, Reorder } from 'framer-motion';
import { Check, X } from 'lucide-react';
import type { DragDropFeaturesBlock } from '../../types';
import { cn } from '@/lib/utils';

interface DragDropFeaturesCardProps {
  block: DragDropFeaturesBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function DragDropFeaturesCard({ block, isCompleted, onMarkComplete, darkMode = false }: DragDropFeaturesCardProps) {
  const { instruction, features, categoryA, categoryB } = block.content;
  const isSortMode = Boolean(categoryA && categoryB);

  if (isSortMode) {
    return (
      <SortModeCard
        block={block}
        instruction={instruction}
        features={features}
        categoryA={categoryA!}
        categoryB={categoryB!}
        isCompleted={isCompleted}
        onMarkComplete={onMarkComplete}
      />
    );
  }

  return <ReorderModeCard block={block} instruction={instruction} features={features} isCompleted={isCompleted} onMarkComplete={onMarkComplete} />;
}

function SortModeCard({
  block,
  instruction,
  features,
  categoryA,
  categoryB,
  isCompleted,
  onMarkComplete,
}: {
  block: DragDropFeaturesBlock;
  instruction: string;
  features: string[];
  categoryA: string;
  categoryB: string;
  isCompleted: boolean;
  onMarkComplete: () => void;
}) {
  const [pool, setPool] = useState<number[]>(() => features.map((_, i) => i));
  const [good, setGood] = useState<number[]>([]);
  const [premature, setPremature] = useState<number[]>([]);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<'good' | 'premature' | null>(null);

  const handleDrop = useCallback(
    (zone: 'good' | 'premature') => {
      if (dragging === null) return;
      setPool((p) => p.filter((i) => i !== dragging));
      setGood((g) => (zone === 'good' ? [...g.filter((i) => i !== dragging), dragging].sort((a, b) => a - b) : g.filter((i) => i !== dragging)));
      setPremature((p) => (zone === 'premature' ? [...p.filter((i) => i !== dragging), dragging].sort((a, b) => a - b) : p.filter((i) => i !== dragging)));
      setDragging(null);
      setDropTarget(null);
    },
    [dragging]
  );

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full',
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent pointer-events-none" />
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[500px] h-64 bg-[radial-gradient(ellipse,rgba(232,57,45,0.06)_0%,transparent_70%)] pointer-events-none" />
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />
      <div className="relative z-10 space-y-6 py-8 sm:py-10 px-6 sm:px-10">
      <div>
        <span className="inline-flex items-center rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-primary-foreground mb-4 inline-block">
          Drag drop features
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-transparent border-0 shadow-none -my-2"
      >
        <p className="text-center text-[15px] text-foreground mb-6">{instruction}</p>

        <div className="rounded-xl bg-primary/10 border border-primary/20 p-5 mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Questions to sort:</p>
          <div className="flex flex-wrap gap-3">
            {pool.map((idx) => (
              <DraggableChip
                key={idx}
                label={features[idx]!}
                isDragging={dragging === idx}
                onDragStart={() => setDragging(idx)}
                onDragEnd={() => setDragging(null)}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <DropZone
            label={categoryA}
            icon={<Check className="w-4 h-4 text-success" />}
            items={good.map((i) => features[i]!)}
            isActive={dropTarget === 'good'}
            onDragOver={(e) => {
              e.preventDefault();
              setDropTarget('good');
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={() => handleDrop('good')}
          />
          <DropZone
            label={categoryB}
            icon={<X className="w-4 h-4 text-destructive" />}
            items={premature.map((i) => features[i]!)}
            isActive={dropTarget === 'premature'}
            onDragOver={(e) => {
              e.preventDefault();
              setDropTarget('premature');
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={() => handleDrop('premature')}
          />
        </div>
      </motion.div>

      {!isCompleted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full max-w-md py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Continue
        </button>
      )}
      </div>
    </div>
  );
}

function DraggableChip({
  label,
  isDragging,
  onDragStart,
  onDragEnd,
}: {
  label: string;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  return (
    <span
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', label);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        'inline-flex rounded-xl bg-primary/20 border border-primary/30 px-4 py-2.5 text-sm font-medium text-foreground cursor-grab active:cursor-grabbing transition-transform hover:scale-[1.02] active:scale-[0.98]',
        isDragging && 'opacity-50'
      )}
    >
      {label}
    </span>
  );
}

function DropZone({
  label,
  icon,
  items,
  isActive,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  label: string;
  icon: React.ReactNode;
  items: string[];
  isActive: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: () => void;
}) {
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      className={cn(
        'rounded-2xl border-2 border-dashed min-h-[120px] p-5 flex flex-col transition-colors',
        isActive ? 'border-primary bg-primary/10' : 'border-border bg-muted/30'
      )}
    >
      <div className="flex items-center gap-2 mt-auto pt-3 border-t border-border">
        {icon}
        <span className="text-sm font-semibold text-foreground">{label}</span>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {items.map((t, i) => (
            <span key={i} className="rounded-lg bg-background/60 px-3 py-1.5 text-xs text-foreground">
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ReorderModeCard({
  block,
  instruction,
  features,
  isCompleted,
  onMarkComplete,
}: {
  block: DragDropFeaturesBlock;
  instruction: string;
  features: string[];
  isCompleted: boolean;
  onMarkComplete: () => void;
}) {
  const [items, setItems] = useState(() => features.map((label, i) => ({ id: `f-${i}`, label })));

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full',
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent pointer-events-none" />
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[500px] h-64 bg-[radial-gradient(ellipse,rgba(232,57,45,0.06)_0%,transparent_70%)] pointer-events-none" />
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />
      <div className="relative z-10 space-y-6 py-8 sm:py-10 px-6 sm:px-10">
      <div>
        <span className="inline-flex items-center rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-primary-foreground mb-4 inline-block">
          Drag drop features
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden bg-transparent border-0 shadow-none"
      >
        <div className="p-0">
          <p className="text-[15px] leading-[1.7] text-foreground font-medium mb-6">{instruction}</p>
          <Reorder.Group as="ul" axis="y" values={items} onReorder={setItems} className="space-y-2 list-none p-0 m-0">
            {items.map((item, index) => (
              <Reorder.Item
                key={item.id}
                value={item}
                as="li"
                className="relative list-none flex items-center gap-4 w-full py-4 px-5 rounded-xl border-2 border-border bg-background cursor-grab active:cursor-grabbing touch-none hover:border-primary/30"
              >
                <span className="text-sm tabular-nums text-muted-foreground w-6">{index + 1}.</span>
                <span className="flex-1 min-w-0 text-[15px] text-foreground">{item.label}</span>
              </Reorder.Item>
            ))}
          </Reorder.Group>
        </div>
      </motion.div>

      {!isCompleted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full max-w-md py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Continue
        </button>
      )}
      </div>
    </div>
  );
}
