'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { Dna, Egg, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export enum CreationPath {
  DNA = 'DNA',
  HATCH = 'HATCH',
  MANUAL = 'MANUAL',
}

type ModuleLibraryCreateModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSelectPath: (path: CreationPath) => void | Promise<void>;
};

export function ModuleLibraryCreateModal({ isOpen, onClose, onSelectPath }: ModuleLibraryCreateModalProps) {
  const [loadingPath, setLoadingPath] = useState<CreationPath | null>(null);

  const isProcessing = loadingPath !== null;

  const handleContinue = async (path: CreationPath) => {
    if (isProcessing) return;
    setLoadingPath(path);

    switch (path) {
      case CreationPath.DNA:
        console.log('Starting DNA-based generation...');
        break;
      case CreationPath.HATCH:
        console.log('Opening guided questionnaire...');
        break;
      case CreationPath.MANUAL:
        console.log('Opening manual editor...');
        break;
      default:
        break;
    }

    try {
      await onSelectPath(path);
    } finally {
      setLoadingPath(null);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={onClose}
        overlayClassName="bg-[rgba(0,0,0,0.8)]"
        className="w-[min(1120px,calc(100vw-2rem))] max-w-none rounded-2xl border border-[#2D333B] bg-[#121214] p-8 shadow-2xl ring-0 sm:p-12"
      >
        <button
          type="button"
          aria-label="Close"
          className="absolute right-5 top-5 inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-[#1C1C1F] hover:text-gray-200"
          onClick={onClose}
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto max-w-[760px] text-center" role="document">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">NEW MODULE</p>
          <DialogTitle id="ml-create-title" className="mt-3 text-3xl font-bold tracking-tight text-white">
            How do you want to create it?
          </DialogTitle>
          <DialogDescription className="mt-3 text-sm text-gray-500">
            Choose a path. You can go back anytime - nothing is saved until you finish a flow.
          </DialogDescription>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
          <MethodCard
            isRecommended
            isLoading={loadingPath === CreationPath.DNA}
            disabled={isProcessing}
            onContinue={() => handleContinue(CreationPath.DNA)}
            continueAriaLabel="Continue with DNA-based module generation"
            icon={<Dna className="h-6 w-6 text-[#3772FF]" strokeWidth={2} />}
            title="From Company Information"
            desc="Uses your company profile - audience and skills so lessons match how your team sells."
            cta="CONTINUE →"
          />
          <MethodCard
            isLoading={loadingPath === CreationPath.HATCH}
            disabled={isProcessing}
            onContinue={() => handleContinue(CreationPath.HATCH)}
            continueAriaLabel="Continue with guided hatch questionnaire"
            icon={<Egg className="h-6 w-6 text-[#3772FF]" strokeWidth={2} />}
            title="Hatch"
            desc="Guided questions - tailored module creation without uploading files first."
            cta="CONTINUE →"
          />
          <MethodCard
            isLoading={loadingPath === CreationPath.MANUAL}
            disabled={isProcessing}
            onContinue={() => handleContinue(CreationPath.MANUAL)}
            continueAriaLabel="Continue with manual module editor"
            icon={<Upload className="h-6 w-6 text-[#3772FF]" strokeWidth={2} />}
            title="Upload or build manually"
            desc="Bring a file or paste content - or start blank with Hatch suggestions along the way."
            cta="CONTINUE →"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MethodCard({
  isRecommended = false,
  isLoading,
  disabled,
  onContinue,
  continueAriaLabel,
  icon,
  title,
  desc,
  cta,
}: {
  isRecommended?: boolean;
  isLoading: boolean;
  disabled: boolean;
  onContinue: () => void;
  continueAriaLabel: string;
  icon: ReactNode;
  title: string;
  desc: string;
  cta: string;
}) {
  return (
    <div
      className={cn(
        'relative flex min-h-[320px] flex-col items-center rounded-xl border border-[#32343A] bg-[#232326] p-6 text-center transition-colors',
        'hover:border-[#5B93FF]/55 hover:bg-[color-mix(in_oklab,#5B93FF_12%,#232326)]',
      )}
    >
      {isRecommended ? (
        <span className="absolute right-4 top-4 rounded-md bg-[#3772FF] px-2 py-1 text-sn-xs font-bold tracking-wide text-white">
          RECOMMENDED
        </span>
      ) : null}
      <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-lg border border-[#32343A] bg-[#1C1D21] text-[#3772FF]">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-white">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-[#C4CBD4]">{desc}</p>
      <button
        type="button"
        aria-label={continueAriaLabel}
        disabled={disabled}
        className={cn(
          'mt-6 inline-flex w-full items-center justify-center rounded-lg bg-[#3772FF] px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-[#2f66e8]',
          'active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70',
        )}
        onClick={onContinue}
      >
        {isLoading ? 'Processing...' : cta}
      </button>
    </div>
  );
}
