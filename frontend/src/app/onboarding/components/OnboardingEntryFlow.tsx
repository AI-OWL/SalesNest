'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { CompanySourcesPanel } from '@/features/onboarding/company-dna-create/CompanySourcesPanel';
import { hasCompanySourcesInput } from '@/features/onboarding/company-dna-create/CompanyDnaCreateScreen';
import { setPendingOnboardingEntryDocs } from '@/features/onboarding/onboardingEntryDocs';
import {
  TEAM_ONBOARDING_DOC_ACCEPT,
  isAcceptedOnboardingDoc,
} from '@/features/onboarding/teamOnboardingDocAttach';
import { analyzeOnboardingSources } from '@/features/onboarding/analyzeOnboardingSources';
import { onbCardShell } from '@/app/onboarding/onboardingBlockTheme';
import { TeamSizePicker, useTeamSizePickerState } from './TeamSizePicker';
import type { OnboardingPathChoice } from './PathSelector';

const ENTRY_FORM_MAX_W = 'max-w-3xl';

function withUrlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

type Props = {
  onComplete: (choice: OnboardingPathChoice) => void | Promise<void>;
  onEnterprise: () => void;
};

export function OnboardingEntryFlow({ onComplete, onEnterprise }: Props) {
  const [website, setWebsite] = useState(() => useOnboardingStore.getState().teamCompanyWebsite);
  const [linkedUrls, setLinkedUrls] = useState<string[]>(() => useOnboardingStore.getState().teamLinkedUrls);
  const [urlDraft, setUrlDraft] = useState('');
  const [extraNotes, setExtraNotes] = useState(() => useOnboardingStore.getState().teamExtraNotes);
  const [docFiles, setDocFiles] = useState<{ id: string; file: File }[]>([]);
  const [docError, setDocError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { presetId, setPresetId, customSize, setCustomSize, teamReady, resolved } = useTeamSizePickerState();
  const { setEntryHandoff, setTeamCompanyWebsite, setTeamLinkedUrls, setTeamExtraNotes } = useOnboardingStore();
  const analysisGen = useRef(0);

  const sourcesReady = hasCompanySourcesInput({
    website,
    linkedUrls,
    docCount: docFiles.length,
    notes: extraNotes,
  });
  const canContinue = sourcesReady && teamReady;

  const addLinkedUrl = useCallback(() => {
    const raw = urlDraft.trim();
    if (!raw) return;
    const u = withUrlHost(raw);
    try {
      // eslint-disable-next-line no-new
      new URL(u);
    } catch {
      setDocError('Enter a valid URL (e.g. blog.example.com)');
      return;
    }
    setDocError(null);
    setLinkedUrls((prev) => (prev.includes(u) ? prev : [...prev, u]));
    setUrlDraft('');
  }, [urlDraft]);

  const addDocFiles = useCallback((files: FileList | null) => {
    setDocError(null);
    if (!files?.length) return;
    const additions: { id: string; file: File }[] = [];
    for (const f of Array.from(files)) {
      if (!isAcceptedOnboardingDoc(f.name)) {
        setDocError('Use PDF, Word, PowerPoint, Excel, HTML, or an image');
        continue;
      }
      additions.push({ id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`, file: f });
    }
    if (additions.length) setDocFiles((prev) => [...prev, ...additions]);
  }, []);

  // Silent background analysis while the user completes entry — no loading UI.
  useEffect(() => {
    if (!sourcesReady) return;
    const gen = ++analysisGen.current;
    const timer = window.setTimeout(() => {
      void (async () => {
        const site = withUrlHost(website);
        const result = await analyzeOnboardingSources({
          website: site,
          linkedUrls: [...linkedUrls],
          docFiles,
          extraNotes: extraNotes.trim(),
        });
        if (gen !== analysisGen.current || !result.ok) return;
        const st = useOnboardingStore.getState();
        st.setEntryHandoff({
          entrySourcesCompleted: true,
          teamCompanyWebsite: site || st.teamCompanyWebsite,
          teamLinkedUrls: [...linkedUrls],
          teamExtraNotes: result.mergedContextNotes || extraNotes.trim(),
          onboardingEnrichment: result.enrichment,
          entryVerticalId: result.patch.verticalId ?? result.patch.industryId,
          entryCustomVertical: result.patch.customVertical ?? result.patch.industryCustom,
          entryIndustrySubvertical: result.patch.industrySubvertical,
          whatSelling: result.mergedPitch,
        });
      })();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [sourcesReady, website, linkedUrls, docFiles, extraNotes]);

  const handleContinue = async () => {
    if (!canContinue || resolved == null) return;
    setBusy(true);
    setDocError(null);
    try {
      const site = withUrlHost(website);

      setTeamCompanyWebsite(site);
      setTeamLinkedUrls([...linkedUrls]);
      setTeamExtraNotes(extraNotes.trim());

      let enrichment = useOnboardingStore.getState().onboardingEnrichment;
      let entryVerticalId = useOnboardingStore.getState().entryVerticalId;
      let entryCustomVertical = useOnboardingStore.getState().entryCustomVertical;
      let entryIndustrySubvertical = useOnboardingStore.getState().entryIndustrySubvertical;
      let whatSelling = useOnboardingStore.getState().whatSelling;

      const analysisReady =
        enrichment &&
        typeof enrichment === 'object' &&
        (enrichment.sources_analyzed === true || enrichment.ai_analysis != null);

      if (!analysisReady && sourcesReady) {
        const result = await analyzeOnboardingSources({
          website: site,
          linkedUrls: [...linkedUrls],
          docFiles,
          extraNotes: extraNotes.trim(),
        });
        if (result.ok) {
          enrichment = result.enrichment;
          entryVerticalId = result.patch.verticalId ?? result.patch.industryId ?? entryVerticalId;
          entryCustomVertical = result.patch.customVertical ?? result.patch.industryCustom ?? entryCustomVertical;
          entryIndustrySubvertical = result.patch.industrySubvertical ?? entryIndustrySubvertical;
          whatSelling = result.mergedPitch || whatSelling;
        }
      }

      setEntryHandoff({
        entrySourcesCompleted: true,
        teamCompanyWebsite: site,
        teamLinkedUrls: [...linkedUrls],
        teamExtraNotes: extraNotes.trim(),
        onboardingEnrichment: enrichment,
        entryVerticalId,
        entryCustomVertical,
        entryIndustrySubvertical,
        whatSelling,
      });

      setPendingOnboardingEntryDocs(docFiles);
      await onComplete({ path: 'team', teamSize: resolved });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn('mx-auto flex w-full flex-col gap-5', ENTRY_FORM_MAX_W)}>
      <input
        ref={fileInputRef}
        type="file"
        accept={TEAM_ONBOARDING_DOC_ACCEPT}
        className="sr-only"
        multiple
        onChange={(e) => {
          addDocFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <header className="shrink-0 space-y-1.5">
        <h1 className="text-balance text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl">
          Tell us about your company &amp; team
        </h1>
        <p className="text-pretty text-sm leading-relaxed text-[color:var(--t2)]">
          One quick form — we read your sources once and pre-fill setup for you.
        </p>
      </header>

      <div className={cn(onbCardShell, 'overflow-hidden')}>
        <div className="px-5 py-6 sm:px-7 sm:py-7">
          <CompanySourcesPanel
            variant="entry"
            primaryUrl={website}
            onPrimaryUrlChange={setWebsite}
            linkedUrls={linkedUrls}
            urlDraft={urlDraft}
            onUrlDraftChange={setUrlDraft}
            onAddLinkedUrl={addLinkedUrl}
            onRemoveLinkedUrl={(u) => setLinkedUrls((prev) => prev.filter((x) => x !== u))}
            docFiles={docFiles}
            docUploadError={docError}
            fileInputRef={fileInputRef}
            onAddDocFiles={addDocFiles}
            onRemoveDocFile={(id) => setDocFiles((prev) => prev.filter((d) => d.id !== id))}
            extraNotes={extraNotes}
            onExtraNotesChange={setExtraNotes}
            showAnalyzingStatus={false}
            showFooterHint={false}
            middleSlot={
              <TeamSizePicker
                variant="entry"
                presetId={presetId}
                customSize={customSize}
                onPresetChange={setPresetId}
                onCustomSizeChange={setCustomSize}
                idPrefix="entry-team"
              />
            }
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-[color:var(--line)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <button
            type="button"
            onClick={onEnterprise}
            disabled={busy}
            className="inline-flex items-center gap-2 text-left text-[12px] text-[color:var(--t3)] transition-colors hover:text-[color:var(--onb-blue)] sm:text-[13px]"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Enterprise workspace? Contact sales
          </button>
          <Button
            type="button"
            size="lg"
            disabled={!canContinue || busy}
            className="h-11 w-full border-0 bg-[color:var(--onb-blue)] text-[15px] font-semibold text-white shadow-none hover:brightness-110 disabled:opacity-40 sm:w-auto sm:min-w-[12rem]"
            onClick={() => void handleContinue()}
          >
            {busy ? 'Continuing…' : 'Continue to setup'}
            <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {!canContinue && !busy ? (
        <p className="text-center text-[12px] text-[color:var(--t3)]">
          Add at least one source and pick a team size to continue.
        </p>
      ) : null}
    </div>
  );
}
