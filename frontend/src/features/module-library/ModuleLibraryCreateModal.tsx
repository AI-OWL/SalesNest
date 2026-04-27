'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Dna, Lightbulb, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ModuleLibraryCreateModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center px-4 py-8"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[520px] overflow-hidden rounded-[12px] border shadow-xl"
        style={{ background: 'var(--ml-s1)', borderColor: 'var(--ml-line2)' }}
        role="dialog"
        aria-modal
        aria-labelledby="ml-create-title"
      >
        <div className="border-b px-[18px] py-4" style={{ borderColor: 'var(--ml-line)' }}>
          <h2 id="ml-create-title" className="text-[14px] font-semibold tracking-[-0.02em]" style={{ color: 'var(--ml-t1)' }}>
            How would you like to build?
          </h2>
          <p className="mt-1 text-[11px] tracking-[-0.01em]" style={{ color: 'var(--ml-t3)' }}>
            AI does the heavy lifting in all three paths.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-[10px] p-[18px] sm:grid-cols-3">
          <MethodCard
            tag="Zero setup"
            tagClass="text-[var(--ml-a)]"
            badge="Recommended"
            icon={<Dna className="h-5 w-5" style={{ color: 'var(--ml-blue)' }} />}
            title="From Company DNA"
            desc="SalesNest already knows your product. Generate a complete module — no interview needed."
            chips={['~60 seconds', 'AI-assisted']}
            href="/hatch/admin/course/create?mode=dna"
            cta="Generate now →"
            onNavigate={onClose}
          />
          <MethodCard
            tag="Guided"
            icon={<Lightbulb className="h-5 w-5" style={{ color: 'var(--ml-blue)' }} />}
            title="AI wizard"
            desc="Answer 3 focused questions. The AI builds a complete, structured module from your answers."
            chips={['3 questions', '~3 minutes']}
            href="/hatch/admin/course/create?mode=wizard"
            cta="Start wizard →"
            onNavigate={onClose}
          />
          <MethodCard
            tag="Full control"
            icon={<Upload className="h-5 w-5" style={{ color: 'var(--ml-t2)' }} />}
            title="Upload or build manually"
            desc="Upload a PDF playbook, paste a script, or build module sections by hand."
            chips={['PDF / Doc / Text', 'Manual']}
            href="/hatch/admin/course"
            cta="Upload content →"
            onNavigate={onClose}
          />
        </div>
        <div className="border-t px-[18px] py-3 text-center" style={{ borderColor: 'var(--ml-line)' }}>
          <button type="button" className="text-[12px] transition-opacity hover:opacity-80" style={{ color: 'var(--ml-t3)' }} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function MethodCard({
  tag,
  tagClass,
  badge,
  icon,
  title,
  desc,
  chips,
  href,
  cta,
  onNavigate,
}: {
  tag: string;
  tagClass?: string;
  badge?: string;
  icon: ReactNode;
  title: string;
  desc: string;
  chips: string[];
  href: string;
  cta: string;
  onNavigate: () => void;
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-[10px] border p-4 transition-colors',
      )}
      style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line)' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--ml-bb)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--ml-line)';
      }}
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className={cn('text-[10px] font-semibold uppercase tracking-wide', tagClass ?? '')}>{tag}</span>
        {badge ? (
          <span
            className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
            style={{ background: 'var(--ml-gt)', color: 'var(--ml-g)' }}
          >
            {badge}
          </span>
        ) : null}
      </div>
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border" style={{ borderColor: 'var(--ml-line2)', background: 'var(--ml-s3)' }}>
        {icon}
      </div>
      <p className="text-[13px] font-semibold tracking-[-0.01em]" style={{ color: 'var(--ml-t1)' }}>
        {title}
      </p>
      <p className="mt-1 flex-1 text-[11px] leading-snug" style={{ color: 'var(--ml-t3)' }}>
        {desc}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {chips.map((c) => (
          <span key={c} className="rounded px-1.5 py-0.5 text-[9px] font-medium" style={{ background: 'var(--ml-s4)', color: 'var(--ml-t2)' }}>
            {c}
          </span>
        ))}
      </div>
      <Link
        href={href}
        className="mt-3 inline-block text-[11px] font-semibold"
        style={{ color: 'var(--ml-blue)' }}
        onClick={onNavigate}
      >
        {cta}
      </Link>
    </div>
  );
}
