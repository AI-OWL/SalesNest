'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { postHatchImproveText } from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeadline,
  DnaFormSection,
  DnaLiveAiTips,
  PillTag,
  PillTagGroup,
  SetupSurfaceTextarea,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import {
  getProductMessagingCoachInsight,
  getProductMessagingLiveTipLines,
} from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchSetupAiActionButton } from '@/features/hatch-admin/components/hatchSetupFormPrimitives';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  HATCH_SETUP_FLOW_CONTENT_MAX,
  HATCH_SETUP_FLOW_FOOTER_BAR_CLASS,
  HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS,
  HATCH_SETUP_FLOW_MAIN_SHELL_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

const EXAMPLE_OBJECTIONS = ['Too expensive', 'We already have a tool', 'Not the right time'];
const EXAMPLE_SCENARIOS = ['Inbound demo request', 'Cold follow-up', 'Renewal conversation'];

const SUGGEST_CHIP_CLASS =
  'inline-flex rounded-[20px] border border-dashed border-sky-500/50 bg-sky-500/[0.08] px-[14px] py-2 text-[13px] font-medium text-sky-950/90 transition-colors hover:border-sky-500/70 hover:bg-sky-500/[0.14] dark:border-sky-400/45 dark:bg-sky-500/12 dark:text-sky-50/95 dark:hover:bg-sky-500/18';

export default function ProductContextPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { isSetup } = paths;
  const {
    hatchConfig,
    companyDna,
    loading,
    saving,
    error,
    fetchHatchConfig,
    fetchCompanyDna,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [productDescription, setProductDescription] = useState('');
  const [coreValueProposition, setCoreValueProposition] = useState('');
  const [commonObjections, setCommonObjections] = useState<string[]>([]);
  const [commonBuyingScenarios, setCommonBuyingScenarios] = useState<string[]>([]);
  const [improving, setImproving] = useState<'product' | 'value' | null>(null);
  const [objDraft, setObjDraft] = useState('');
  const [scenarioDraft, setScenarioDraft] = useState('');

  useEffect(() => {
    fetchHatchConfig();
    fetchCompanyDna();
  }, [fetchHatchConfig, fetchCompanyDna]);

  useEffect(() => {
    if (hatchConfig) {
      setProductDescription(hatchConfig.product_description || '');
      setCoreValueProposition(hatchConfig.core_value_proposition || '');
      setCommonObjections(hatchConfig.common_objections || []);
      setCommonBuyingScenarios(hatchConfig.common_buying_scenarios || []);
    }
  }, [hatchConfig]);

  const productCoachInsight = useMemo(
    () =>
      getProductMessagingCoachInsight({
        productFilled: !!productDescription.trim(),
        valueFilled: !!coreValueProposition.trim(),
        objectionCount: commonObjections.length,
      }),
    [productDescription, coreValueProposition, commonObjections.length],
  );

  const messagingLiveTips = useMemo(
    () =>
      getProductMessagingLiveTipLines({
        productFilled: !!productDescription.trim(),
        valueFilled: !!coreValueProposition.trim(),
        objectionCount: commonObjections.length,
        scenarioCount: commonBuyingScenarios.length,
      }),
    [productDescription, coreValueProposition, commonObjections.length, commonBuyingScenarios.length],
  );

  const handleSave = async () => {
    clearError();
    if (!productDescription.trim() || !coreValueProposition.trim()) return;
    const success = await saveHatchConfig({
      product_description: productDescription,
      core_value_proposition: coreValueProposition,
      common_objections: commonObjections,
      common_buying_scenarios: commonBuyingScenarios,
    });
    if (success) router.push(paths.configure);
  };

  const pullObjectionsFromDna = () => {
    const fromAi = companyDna?.ai_generated_objections?.map((o) => o.objection) || [];
    const merged = [...new Set([...commonObjections, ...fromAi])];
    setCommonObjections(merged.slice(0, 15));
  };

  const addObjection = () => {
    const t = objDraft.trim();
    if (!t || commonObjections.length >= 15) return;
    setCommonObjections([...commonObjections, t]);
    setObjDraft('');
  };

  const addScenario = () => {
    const t = scenarioDraft.trim();
    if (!t || commonBuyingScenarios.length >= 15) return;
    setCommonBuyingScenarios([...commonBuyingScenarios, t]);
    setScenarioDraft('');
  };

  if (loading && !hatchConfig) {
    const loadingBody = (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
    return isSetup ? loadingBody : <HatchLeadLibraryPageChrome>{loadingBody}</HatchLeadLibraryPageChrome>;
  }

  const pageBody = (
    <div className={cn('mx-auto w-full', HATCH_SETUP_FLOW_CONTENT_MAX)}>
      <header className="mb-8 space-y-3">
        <ChapterLabel>Chapter two</ChapterLabel>
        <SetupHeadline className="text-balance text-[1.625rem] font-semibold sm:text-[1.75rem]">
          Product &amp; messaging
        </SetupHeadline>
        <div className={HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS} aria-hidden />
        <p className="max-w-3xl text-[15px] font-normal leading-relaxed text-muted-foreground">
          Help us understand what you sell and how you position it.
        </p>
      </header>

      <div className="mb-6">
        <SetupAiCoachBanner>{productCoachInsight}</SetupAiCoachBanner>
      </div>

      <div className="flex flex-col gap-6">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-4 py-3 text-sm text-[var(--sn-red)] shadow-sm"
          >
            {error}
          </div>
        ) : null}

        <div className={HATCH_SETUP_FLOW_MAIN_SHELL_CLASS}>
          <div className="relative space-y-5 p-5 sm:p-6">
            <div className="flex w-full flex-wrap items-start justify-between gap-4 border-b border-border/50 pb-6 dark:border-white/[0.06]">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">Messaging preview</h2>
                <p className="text-[14px] font-normal leading-relaxed text-muted-foreground">
                  Live summary of what reps will see in scenarios—edit the fields below to update.
                </p>
              </div>
            </div>

            <DnaLiveAiTips title="Suggestions for this page" lines={messagingLiveTips} />

            <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
              <div className="space-y-5">
                <DnaFormSection
                  variant="attention"
                  icon="lightbulb"
                  title="Narrative"
                  subtitle="What reps read before drills — mirrors “what you sell” below."
                >
                  <p className="text-[13px] font-normal leading-relaxed text-foreground">
                    {productDescription.trim()
                      ? productDescription
                      : 'Describe your product or service in a few sentences—what it does, who it’s for, and the outcome buyers get.'}
                  </p>
                </DnaFormSection>
                <DnaFormSection
                  variant="optional"
                  icon="sparkles"
                  title="Value story"
                  subtitle="Why buyers pick you — keep it one tight paragraph."
                >
                  <p
                    className={cn(
                      'text-[13px] font-normal leading-relaxed',
                      coreValueProposition.trim() ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {coreValueProposition.trim()
                      ? coreValueProposition
                      : 'Your core value proposition will appear here—why customers choose you over alternatives.'}
                  </p>
                </DnaFormSection>
              </div>

              <div className="space-y-5">
                <DnaFormSection
                  variant="ai"
                  icon="sparkles"
                  title="Common objections"
                  subtitle="Rehearse answers to what buyers actually say — add from suggestions or type your own."
                >
                  <div className="flex flex-wrap justify-end gap-2">
                    <HatchSetupAiActionButton label="Generate" loading={false} onClick={pullObjectionsFromDna} />
                  </div>
                  <PillTagGroup className="mt-3">
                    {EXAMPLE_OBJECTIONS.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          if (commonObjections.includes(ex) || commonObjections.length >= 15) return;
                          setCommonObjections([...commonObjections, ex]);
                        }}
                        className={SUGGEST_CHIP_CLASS}
                      >
                        {ex}
                      </button>
                    ))}
                    {commonObjections.map((o, i) => (
                      <PillTag
                        key={`${o}-${i}`}
                        tone="amber"
                        onRemove={() => setCommonObjections(commonObjections.filter((_, j) => j !== i))}
                      >
                        {o}
                      </PillTag>
                    ))}
                  </PillTagGroup>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={objDraft}
                      onChange={(e) => setObjDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addObjection())}
                      placeholder="Add objection…"
                      className="min-w-0 flex-1 border-0 border-b-2 border-border bg-transparent py-2 text-[13px] outline-none focus-visible:border-foreground"
                    />
                    <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-full" onClick={addObjection}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </DnaFormSection>

                <DnaFormSection
                  variant="optional"
                  icon="lightbulb"
                  title="Buying scenarios"
                  subtitle="Context for practice: inbound, renewal, exec sponsor, and more."
                >
                  <PillTagGroup>
                    {EXAMPLE_SCENARIOS.map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          if (commonBuyingScenarios.includes(ex) || commonBuyingScenarios.length >= 15) return;
                          setCommonBuyingScenarios([...commonBuyingScenarios, ex]);
                        }}
                        className={SUGGEST_CHIP_CLASS}
                      >
                        {ex}
                      </button>
                    ))}
                    {commonBuyingScenarios.map((o, i) => (
                      <PillTag
                        key={`${o}-${i}`}
                        tone="violet"
                        onRemove={() => setCommonBuyingScenarios(commonBuyingScenarios.filter((_, j) => j !== i))}
                      >
                        {o}
                      </PillTag>
                    ))}
                  </PillTagGroup>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={scenarioDraft}
                      onChange={(e) => setScenarioDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addScenario())}
                      placeholder="Add scenario…"
                      className="min-w-0 flex-1 border-0 border-b-2 border-border bg-transparent py-2 text-[13px] outline-none focus-visible:border-foreground"
                    />
                    <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-full" onClick={addScenario}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </DnaFormSection>
              </div>
            </div>

            <div className="space-y-4 border-t border-border/60 pt-6 dark:border-white/[0.06]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Edit narrative</p>
              <div className="grid gap-5 lg:grid-cols-2">
                <DnaFormSection
                  variant="attention"
                  icon="lightbulb"
                  title="What you sell"
                  subtitle="Required — voice drills and modules pull from this language."
                >
                  <div className="flex flex-wrap justify-end gap-2">
                    <HatchSetupAiActionButton
                      label="Improve with AI"
                      loading={improving === 'product'}
                      disabled={!productDescription.trim()}
                      onClick={async () => {
                        setImproving('product');
                        const res = await postHatchImproveText({
                          text: productDescription.trim(),
                          context: 'Product & messaging — what we sell',
                        });
                        setImproving(null);
                        if (res.data?.improved) setProductDescription(res.data.improved);
                      }}
                    />
                  </div>
                  <SetupSurfaceTextarea
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    rows={4}
                    placeholder="Describe your product or service…"
                    className="mt-2"
                  />
                </DnaFormSection>
                <DnaFormSection
                  variant="optional"
                  icon="sparkles"
                  title="Core value proposition"
                  subtitle="Why customers choose you — sharpen after the product paragraph."
                >
                  <div className="flex flex-wrap justify-end gap-2">
                    <HatchSetupAiActionButton
                      label="Improve with AI"
                      loading={improving === 'value'}
                      disabled={!coreValueProposition.trim()}
                      onClick={async () => {
                        setImproving('value');
                        const res = await postHatchImproveText({
                          text: coreValueProposition.trim(),
                          context: 'Core value proposition for buyers',
                        });
                        setImproving(null);
                        if (res.data?.improved) setCoreValueProposition(res.data.improved);
                      }}
                    />
                  </div>
                  <SetupSurfaceTextarea
                    value={coreValueProposition}
                    onChange={(e) => setCoreValueProposition(e.target.value)}
                    rows={4}
                    placeholder="Main value you deliver…"
                    className="mt-2"
                  />
                </DnaFormSection>
              </div>
            </div>
          </div>
        </div>

        <div className={HATCH_SETUP_FLOW_FOOTER_BAR_CLASS}>
          <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" asChild>
            <Link href={paths.dna}>Back</Link>
          </Button>
          <Button
            className="rounded-xl"
            onClick={handleSave}
            disabled={saving || !productDescription.trim() || !coreValueProposition.trim()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );

  return isSetup ? pageBody : <HatchLeadLibraryPageChrome>{pageBody}</HatchLeadLibraryPageChrome>;
}
