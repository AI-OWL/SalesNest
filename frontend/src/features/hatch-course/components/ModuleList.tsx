'use client';

import { useRef, useState } from 'react';
import type { Module } from '@/store/hatchCourseStore';
import { ModuleCard } from './ModuleCard';

interface ModuleListProps {
  modules: Module[];
  courseId: string;
  onReorder: (items: { id: string; order_index: number }[]) => void;
  onDelete: (moduleId: string) => void;
}

export function ModuleList({ modules, courseId, onReorder, onDelete }: ModuleListProps) {
  const sorted = [...modules].sort((a, b) => a.order_index - b.order_index);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const dragNodeRef = useRef<HTMLDivElement | null>(null);

  function handleDragStart(e: React.DragEvent<HTMLDivElement>, index: number) {
    setDragIndex(index);
    dragNodeRef.current = e.currentTarget;
    e.dataTransfer.effectAllowed = 'move';
    // Make the drag image slightly transparent
    requestAnimationFrame(() => {
      if (dragNodeRef.current) {
        dragNodeRef.current.style.opacity = '0.4';
      }
    });
  }

  function handleDragEnter(index: number) {
    if (dragIndex === null) return;
    if (index !== overIndex) {
      setOverIndex(index);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }

  function handleDragEnd() {
    if (dragNodeRef.current) {
      dragNodeRef.current.style.opacity = '1';
    }

    if (dragIndex !== null && overIndex !== null && dragIndex !== overIndex) {
      const reordered = [...sorted];
      const [moved] = reordered.splice(dragIndex, 1);
      reordered.splice(overIndex, 0, moved);

      const items = reordered.map((mod, idx) => ({
        id: mod.id,
        order_index: idx,
      }));

      onReorder(items);
    }

    setDragIndex(null);
    setOverIndex(null);
    dragNodeRef.current = null;
  }

  if (sorted.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p className="text-sm">No modules yet. Add your first module to get started.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {sorted.map((mod, index) => (
        <div
          key={mod.id}
          draggable
          onDragStart={(e) => handleDragStart(e, index)}
          onDragEnter={() => handleDragEnter(index)}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          className={
            dragIndex !== null && overIndex === index && dragIndex !== index
              ? 'border-t-2 border-primary rounded'
              : ''
          }
        >
          <ModuleCard
            module={mod}
            courseId={courseId}
            index={index}
            onDelete={onDelete}
          />
        </div>
      ))}
    </div>
  );
}
