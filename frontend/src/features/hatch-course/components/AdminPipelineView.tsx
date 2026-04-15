'use client';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, GripVertical, Layers, Check, Pencil, X, FileStack } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModulePipelineNodeGraphic } from '@/features/hatch-course/components/modulePipelineNodeGraphic';
import type { Module } from '@/store/hatchCourseStore';

// Layout constants
const PLATFORM_SIZE = 140;
const BUILDING_SIZE = 94;
const BUILDING_RENDER_H = Math.round(BUILDING_SIZE * 1.2); // ~113
const PLATFORM_HEIGHT = 58;
const TOTAL_NODE_HEIGHT = BUILDING_RENDER_H + 8 + PLATFORM_HEIGHT;
const CENTER_X = 240;
const ZIGZAG_OFFSET = 130;
const START_Y = 120;
const VERTICAL_STEP = 280;

// Map admin statuses to shared building variants
const STATUS_TO_VARIANT: Record<string, 'completed' | 'active' | 'locked'> = {
  draft: 'locked',
  ready: 'active',
  published: 'completed',
};

// Capsule styling per admin status (using design tokens)
const CAPSULE_STYLES: Record<string, string> = {
  draft: 'bg-card border-border text-muted-foreground',
  ready: 'bg-card border-primary/30 text-primary',
  published: 'bg-card border-success/30 text-success',
};

function getNodePositions(count: number): { x: number; y: number }[] {
  const positions: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const x = i % 2 === 0 ? CENTER_X - ZIGZAG_OFFSET : CENTER_X + ZIGZAG_OFFSET;
    positions.push({ x, y: START_Y + i * VERTICAL_STEP });
  }
  return positions;
}

function getPathBounds(count: number): { width: number; height: number } {
  return {
    width: CENTER_X + ZIGZAG_OFFSET + PLATFORM_SIZE + 60,
    height: START_Y + Math.max(0, count - 1) * VERTICAL_STEP + TOTAL_NODE_HEIGHT + 120,
  };
}

function roadPath(x0: number, y0: number, x1: number, y1: number): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const midY = (y0 + y1) / 2;
  const bend = Math.min(Math.abs(dx) * 0.6, Math.abs(dy) * 0.4);
  const c1x = x0 + (dx > 0 ? bend : -bend);
  const c2x = x1 - (dx > 0 ? bend : -bend);
  return `M ${x0} ${y0} C ${c1x} ${midY}, ${c2x} ${midY}, ${x1} ${y1}`;
}

/* ─── Road Segment (CSS-variable-driven) ─── */
function AdminRoadSegment({
  from,
  to,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
}) {
  const pathD = roadPath(from.x, from.y, to.x, to.y);
  return (
    <g>
      {/* Shadow */}
      <path
        d={pathD} fill="none"
        stroke="hsl(var(--pipeline-road-shadow))"
        strokeWidth="28" strokeLinecap="round"
        transform="translate(2, 4)"
        style={{ strokeOpacity: 'var(--pipeline-road-shadow-opacity)' }}
      />
      {/* Road bed */}
      <path d={pathD} fill="none" stroke="hsl(var(--primary))" strokeWidth="22" strokeLinecap="round" opacity={0.2} />
      {/* Road surface */}
      <path d={pathD} fill="none" stroke="hsl(var(--primary))" strokeWidth="8" strokeLinecap="round" opacity={0.9} />
      {/* Lane markings */}
      <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-lane))" strokeWidth="2" strokeDasharray="8 6" strokeLinecap="round" style={{ strokeOpacity: 'var(--pipeline-road-lane-opacity)' }} />
    </g>
  );
}

/* ─── Add Module Button (between buildings) ─── */
function AddModuleButton({
  x,
  y,
  onClick,
}: {
  x: number;
  y: number;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      className="absolute z-20 flex items-center justify-center w-10 h-10 rounded-full border-2 border-dashed border-primary/40 bg-card text-primary/60 hover:border-primary hover:text-primary hover:bg-primary/5 hover:shadow-lg transition-all"
      style={{
        left: x - 20,
        top: y - 20,
      }}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.95 }}
      title="Add module here"
    >
      <Plus className="w-5 h-5" />
    </motion.button>
  );
}

/* ─── Main AdminPipelineView ─── */

interface AdminPipelineViewProps {
  modules: Module[];
  onEnterModule: (moduleId: string) => void;
  onReorder: (items: { id: string; order_index: number }[]) => void;
  onAddModule: (afterIndex: number) => void;
  onDeleteModule: (moduleId: string) => void;
  onUpdateModule: (moduleId: string, data: Partial<Pick<Module, 'title' | 'description' | 'is_required'>>) => void;
  onQuickModuleFromDoc?: () => void;
}

export function AdminPipelineView({
  modules,
  onEnterModule,
  onReorder,
  onAddModule,
  onDeleteModule,
  onUpdateModule,
  onQuickModuleFromDoc,
}: AdminPipelineViewProps) {
  const [hoveredModule, setHoveredModule] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRequired, setEditRequired] = useState(true);
  const cancelNextSaveRef = useRef(false);

  const sortedModules = useMemo(
    () => [...modules].sort((a, b) => a.order_index - b.order_index),
    [modules],
  );

  const editingModule = useMemo(
    () => (editingModuleId ? sortedModules.find((m) => m.id === editingModuleId) ?? null : null),
    [editingModuleId, sortedModules],
  );

  useEffect(() => {
    if (!editingModule) return;
    setEditTitle(editingModule.title ?? '');
    setEditDescription(editingModule.description ?? '');
    setEditRequired(Boolean(editingModule.is_required));
  }, [editingModule]);

  const positions = useMemo(() => getNodePositions(sortedModules.length), [sortedModules.length]);
  const { width: pathWidth, height: pathHeight } = useMemo(
    () => getPathBounds(sortedModules.length),
    [sortedModules.length],
  );

  // Compute midpoints for "+" buttons
  const midpoints = useMemo(() => {
    const mids: { x: number; y: number }[] = [];
    for (let i = 0; i < positions.length - 1; i++) {
      mids.push({
        x: (positions[i].x + positions[i + 1].x) / 2,
        y: (positions[i].y + positions[i + 1].y) / 2,
      });
    }
    return mids;
  }, [positions]);

  // Drag-and-drop handlers
  const handleDragStart = useCallback((index: number) => {
    setDragIndex(index);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === index) return;
  }, [dragIndex]);

  const handleDrop = useCallback(
    (targetIndex: number) => {
      if (dragIndex === null || dragIndex === targetIndex) {
        setDragIndex(null);
        return;
      }
      const newOrder = [...sortedModules];
      const [moved] = newOrder.splice(dragIndex, 1);
      newOrder.splice(targetIndex, 0, moved);
      const items = newOrder.map((m, i) => ({ id: m.id, order_index: i }));
      onReorder(items);
      setDragIndex(null);
    },
    [dragIndex, sortedModules, onReorder],
  );

  const handleDeleteClick = useCallback(
    (moduleId: string) => {
      if (confirmDeleteId === moduleId) {
        onDeleteModule(moduleId);
        setConfirmDeleteId(null);
      } else {
        setConfirmDeleteId(moduleId);
      }
    },
    [confirmDeleteId, onDeleteModule],
  );

  const handleSaveEdit = useCallback(() => {
    if (cancelNextSaveRef.current) {
      cancelNextSaveRef.current = false;
      return;
    }
    if (!editingModuleId) return;
    onUpdateModule(editingModuleId, {
      title: editTitle.trim() || 'Untitled Module',
      description: editDescription.trim() ? editDescription.trim() : null,
      is_required: editRequired,
    });
    setEditingModuleId(null);
  }, [editingModuleId, onUpdateModule, editTitle, editDescription, editRequired]);

  const handleCancelEdit = useCallback(() => {
    cancelNextSaveRef.current = true;
    setEditingModuleId(null);
  }, []);

  if (sortedModules.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
          <Layers className="w-8 h-8 text-primary" />
        </div>
        <p className="text-muted-foreground mb-4">
          No modules yet. Add your first module to start building the course path.
        </p>
        <button
          type="button"
          onClick={() => onAddModule(-1)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-primary/40 text-primary hover:border-primary hover:bg-primary/5 transition-all"
        >
          <Plus className="w-4 h-4" />
          Add First Module
        </button>
        {onQuickModuleFromDoc ? (
          <div className="mt-6 flex flex-col items-center gap-2 border-t border-border pt-6 w-full max-w-sm">
            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={onQuickModuleFromDoc}>
              <FileStack className="h-4 w-4" />
              Quick module from doc
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-full overflow-x-auto" style={{ minHeight: pathHeight }}>
      <div className="relative flex justify-center">
        <div className="relative shrink-0" style={{ width: pathWidth, height: pathHeight }}>
          {/* Road SVG */}
          <svg
            width={pathWidth}
            height={pathHeight}
            viewBox={`0 0 ${pathWidth} ${pathHeight}`}
            className="absolute left-0 top-0 pointer-events-none z-0"
            aria-hidden
          >
            {positions.length > 1 &&
              positions.slice(0, -1).map((from, i) => (
                <AdminRoadSegment
                  key={i}
                  from={from}
                  to={positions[i + 1]}
                />
              ))}
          </svg>

          {/* "+" buttons between module stops */}
          {midpoints.map((mid, i) => (
            <AddModuleButton
              key={`add-${i}`}
              x={mid.x}
              y={mid.y}
              onClick={() => onAddModule(i)}
            />
          ))}

          {/* Module nodes (car or building — see PIPELINE_MODULE_VISUAL) */}
          {sortedModules.map((module, index) => {
            const pos = positions[index];
            const isHovered = hoveredModule === index;
            const isDragging = dragIndex === index;
            const isEditing = editingModuleId === module.id;
            const blockCount = module.content_blocks?.length ?? 0;
            const nodeVariant = STATUS_TO_VARIANT[module.status] ?? 'locked';
            const capsuleClass = CAPSULE_STYLES[module.status] ?? CAPSULE_STYLES.draft;

            return (
              <motion.div
                key={module.id}
                className={`absolute flex flex-col items-center z-10 ${isDragging ? 'opacity-50' : ''}`}
                style={{
                  left: pos.x - PLATFORM_SIZE / 2,
                  top: pos.y - TOTAL_NODE_HEIGHT / 2,
                }}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={() => handleDrop(index)}
                onDragEnd={() => setDragIndex(null)}
                onMouseEnter={() => setHoveredModule(index)}
                onMouseLeave={() => {
                  setHoveredModule(null);
                  setConfirmDeleteId(null);
                }}
              >
                {/* Module graphic (K5 car by default — switch via PIPELINE_MODULE_VISUAL) */}
                <motion.button
                  type="button"
                  onClick={() => onEnterModule(module.id)}
                  className="flex flex-col items-center outline-none transition-transform focus:ring-2 focus:ring-primary/40 focus:ring-offset-2"
                  whileHover={{ scale: 1.05, y: -5 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <div
                    className="relative z-10 mb-1 flex min-w-0 items-center justify-center overflow-visible"
                    style={{ minHeight: BUILDING_RENDER_H }}
                  >
                    <ModulePipelineNodeGraphic variant={nodeVariant} size={BUILDING_SIZE} index={index} />
                    {/* Ready puck — green checkmark badge to the left of the node */}
                    {module.status === 'ready' && (
                      <div className="absolute -left-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-full bg-success shadow-lg shadow-success/30 border-2 border-white">
                        <Check className="w-4 h-4 text-white" strokeWidth={3} />
                      </div>
                    )}
                    {/* Drag handle */}
                    <div className="absolute top-1 left-0 p-1 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
                      <GripVertical className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </div>

                  {/* Step capsule */}
                  <div
                    className={`rounded-full flex flex-col items-center justify-center min-w-[200px] px-4 py-2.5 border transition-all ${capsuleClass}`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                      Module {index + 1}
                    </span>
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingModuleId(module.id);
                        }}
                        className="text-sm font-semibold leading-tight line-clamp-2 text-center max-w-[180px] hover:underline underline-offset-4"
                        title="Click to edit title"
                      >
                        {module.title}
                      </button>
                    ) : (
                      <input
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelEdit();
                          }
                        }}
                        onBlur={() => handleSaveEdit()}
                        className="w-[220px] max-w-full rounded-lg border border-border bg-background/80 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="Module title"
                      />
                    )}

                    {/* Description (inline) */}
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingModuleId(module.id);
                        }}
                        className="mt-1 text-[10px] opacity-60 max-w-[220px] text-center line-clamp-2 hover:underline underline-offset-4"
                        title="Click to edit description"
                      >
                        {module.description ? module.description : 'Add description'}
                      </button>
                    ) : (
                      <textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelEdit();
                          }
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault();
                            handleSaveEdit();
                          }
                        }}
                        className="mt-1 w-[260px] max-w-full rounded-lg border border-border bg-background/80 px-3 py-1.5 text-[10px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y"
                        rows={2}
                        placeholder="Description (optional)"
                      />
                    )}

                    {isEditing ? (
                      <label
                        className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={editRequired}
                          onChange={(e) => setEditRequired(e.target.checked)}
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        Required
                      </label>
                    ) : null}

                    <span className="text-[10px] opacity-50 mt-1">
                      {blockCount} block{blockCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                </motion.button>

                {/* Actions — appear on hover */}
                {isHovered && !isEditing && (
                  <div className="mt-2 flex items-center gap-2">
                    <motion.button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingModuleId(module.id);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-card border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      title="Edit module"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClick(module.id);
                      }}
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs transition-all ${
                        confirmDeleteId === module.id
                          ? 'bg-destructive text-destructive-foreground'
                          : 'bg-card border border-border text-muted-foreground hover:text-destructive hover:border-destructive/30'
                      }`}
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      title="Delete module"
                    >
                      <Trash2 className="w-3 h-3" />
                      {confirmDeleteId === module.id ? 'Confirm' : 'Delete'}
                    </motion.button>
                  </div>
                )}

                {/* Cancel editing button */}
                {isEditing && (
                  <motion.button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCancelEdit();
                    }}
                    className="mt-2 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-card border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    title="Cancel editing"
                  >
                    <X className="w-3 h-3" />
                    Cancel
                  </motion.button>
                )}
              </motion.div>
            );
          })}

          {/* "+" at the very end of the path */}
          {positions.length > 0 && (
            <AddModuleButton
              x={positions[positions.length - 1].x}
              y={positions[positions.length - 1].y + TOTAL_NODE_HEIGHT / 2 + 40}
              onClick={() => onAddModule(sortedModules.length - 1)}
            />
          )}
        </div>
      </div>

      {onQuickModuleFromDoc ? (
        <div className="mt-6 flex justify-center border-t border-border pt-4">
          <Button type="button" variant="outline" size="sm" className="gap-2" onClick={onQuickModuleFromDoc}>
            <FileStack className="h-4 w-4" />
            Quick module from doc
          </Button>
        </div>
      ) : null}
    </div>
  );
}
