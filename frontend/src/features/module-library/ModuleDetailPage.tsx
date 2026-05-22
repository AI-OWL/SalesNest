'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, GripVertical, MoreHorizontal, Plus } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { fetchLabPageData } from '@/lib/api/labFetch';
import type { LabModule } from '@/lib/types/lab';
import type { ContentBlock, Course, Module } from '@/store/hatchCourseStore';
import { accentKeyForModule, moduleStatusBadge, moduleTypeLabel } from '@/features/module-library/model';
import type { ModuleStatus } from '@/lib/types/lab';
import { PageHeader } from '@/components/ui/PageHeader';
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref';

function blockKindLabel(t: string): string {
  if (t.includes('call') || t === 'arena_call' || t === 'interactive_call') return 'Voice drill';
  if (t.includes('quiz') || t === 'checkpoint') return 'Hatch scored';
  return 'Reading';
}

function findModuleInLabData(modules: LabModule[], id: string): LabModule | null {
  return modules.find((m) => m.id === id) ?? null;
}

export function ModuleDetailPage({ moduleId }: { moduleId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [labMod, setLabMod] = useState<LabModule | null>(null);
  const [hatchModule, setHatchModule] = useState<Module | null>(null);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await fetchLabPageData();
    if (r.error || !r.data) {
      setErr(r.error || 'Failed to load');
      setLoading(false);
      return;
    }
    const m = findModuleInLabData(r.data.modules, moduleId);
    if (!m) {
      setErr('Module not found');
      setLabMod(null);
      setHatchModule(null);
      setLoading(false);
      return;
    }
    setLabMod(m);
    const res = await api.get<Course>(`/api/hatch/courses/${m.courseId}`);
    if (res.error || !res.data) {
      setErr(res.error || 'Failed to load course');
      setHatchModule(null);
      setLoading(false);
      return;
    }
    const hm = (res.data.modules ?? []).find((x) => x.id === moduleId) ?? null;
    setHatchModule(hm);
    setLoading(false);
  }, [moduleId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="sn-module-library ml-shell flex flex-1 items-center justify-center p-8" style={{ background: 'var(--ml-bg)' }}>
        <p className="text-sm" style={{ color: 'var(--ml-t3)' }}>
          Loading…
        </p>
      </div>
    );
  }

  if (err || !labMod) {
    return (
      <div className="sn-module-library ml-shell flex flex-1 flex-col items-center justify-center gap-3 p-8" style={{ background: 'var(--ml-bg)' }}>
        <p className="text-sm" style={{ color: 'var(--ml-t3)' }}>
          {err || 'Module not found'}
        </p>
        <Link href="/library" className="text-[13px] font-medium" style={{ color: 'var(--ml-blue)' }}>
          ← Back to library
        </Link>
      </div>
    );
  }

  const blocks = [...(hatchModule?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index);
  const badge = moduleStatusBadge(labMod.status as ModuleStatus);

  return (
    <div className="sn-module-library ml-shell flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ background: 'var(--ml-bg)' }}>
        <PageHeader
          className="border-[color:var(--ml-line)]"
          overline="Module"
          title={labMod.title}
          description={`${blocks.length} lessons · ~${labMod.estimatedMins} min · ${labMod.sessionCount} practice sessions`}
          backHref="/library"
          backLabel="Back to library"
          actions={
            <>
              <span
                className="rounded px-2 py-0.5 text-[10px] font-semibold"
                style={{ background: badge.bg, color: badge.fg }}
              >
                {badge.label}
              </span>
              <button type="button" className="btn-ghost text-[11px] font-medium">
                Preview
              </button>
              <button type="button" className="btn-primary text-[11px] font-semibold">
                Publish
              </button>
            </>
          }
        />
        <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="ml-body min-h-0 flex-1 overflow-y-auto border-r" style={{ borderColor: 'var(--ml-line)' }}>
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.03em]" style={{ color: 'var(--ml-t3)' }}>
            Lessons
          </p>
          <ul className="space-y-2">
            {blocks.map((b: ContentBlock, i: number) => (
              <li
                key={b.id}
                className="flex items-center gap-3 rounded-[10px] border px-3 py-2.5"
                style={{ borderColor: 'var(--ml-line)', background: 'var(--ml-s2)' }}
              >
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab opacity-50" aria-hidden />
                <span className="w-6 text-[11px] tabular-nums" style={{ color: 'var(--ml-t3)' }}>
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium" style={{ color: 'var(--ml-t1)' }}>
                    {b.block_type.replace(/_/g, ' ')}
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--ml-t3)' }}>
                    {blockKindLabel(b.block_type)}
                  </p>
                </div>
                <span className="text-[10px]" style={{ color: 'var(--ml-t3)' }}>
                  ~2 min
                </span>
                <button type="button" className="shrink-0 p-1" style={{ color: 'var(--ml-t2)' }} aria-label="Lesson menu">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-[10px] border border-dashed py-3 text-[12px] font-medium transition-colors"
            style={{ borderColor: 'var(--ml-bb)', color: 'var(--ml-blue)', background: 'transparent' }}
            onClick={() => router.push(libraryModuleEditorHref(moduleId))}
          >
            <Plus className="h-4 w-4" />
            Add lesson
          </button>
        </div>
        <aside className="w-[280px] shrink-0 overflow-y-auto p-5" style={{ background: 'var(--ml-bg)' }}>
          <div className="mb-3 flex flex-col gap-2">
            <Link
              href={`/hatch/admin/course/modules/${moduleId}`}
              className="block rounded-[7px] py-2 text-center text-[11px] font-semibold text-white"
              style={{ background: 'var(--ml-blue)' }}
            >
              Open in editor
            </Link>
            <button
              type="button"
              className="rounded-[7px] border py-2 text-[11px] font-medium"
              style={{ borderColor: 'var(--ml-line2)', color: 'var(--ml-t2)' }}
            >
              Save draft
            </button>
          </div>
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide" style={{ color: 'var(--ml-t3)' }}>
            Category
          </label>
          <select
            className="mb-4 w-full rounded-lg border px-2 py-2 text-[12px]"
            style={{ borderColor: 'var(--ml-line)', background: 'var(--ml-s2)', color: 'var(--ml-t1)' }}
            defaultValue={accentKeyForModule(labMod)}
          >
            <option value="cold_call">Cold call / Voice</option>
            <option value="enterprise">Enterprise / Discovery</option>
            <option value="objections">Objections</option>
            <option value="new_hire">New hire</option>
            <option value="closing">Closing</option>
            <option value="custom">Custom</option>
          </select>
          <p className="mb-4 text-[11px]" style={{ color: 'var(--ml-t3)' }}>
            Est. duration ~{labMod.estimatedMins} min · {labMod.sectionCount} lessons
          </p>
          <p className="mb-1 text-[10px] font-medium uppercase tracking-wide" style={{ color: 'var(--ml-t3)' }}>
            Track
          </p>
          <p className="mb-4 text-[12px]" style={{ color: 'var(--ml-t1)' }}>
            {moduleTypeLabel(labMod)}
          </p>
          <p className="text-[11px]" style={{ color: 'var(--ml-t3)' }}>
            Last edited {new Date(labMod.lastUpdatedAt).toLocaleString()}
          </p>
          <button
            type="button"
            className="mt-6 flex w-full items-center justify-between border-t pt-4 text-left text-[11px] font-medium"
            style={{ borderColor: 'var(--ml-line)', color: 'var(--ml-t2)' }}
            onClick={() => setDangerOpen((o) => !o)}
          >
            Danger zone
            {dangerOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
          {dangerOpen ? (
            <div className="mt-3 space-y-2">
              <button
                type="button"
                className="w-full rounded-lg border py-2 text-[11px] font-medium"
                style={{ borderColor: 'var(--ml-line)', color: 'var(--ml-t2)' }}
              >
                Archive module
              </button>
              <button type="button" className="w-full rounded-lg py-2 text-[11px] font-medium text-red-400">
                Delete module
              </button>
            </div>
          ) : null}
        </aside>
        </div>
      </div>
    </div>
  );
}
