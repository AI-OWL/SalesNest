'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { postHatchImproveText } from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeadline,
  SetupChapterProgressBars,
  PillTag,
  PillTagGroup,
  SetupSurfaceTextarea,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getProductMessagingCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchSetupAiActionButton } from '@/features/hatch-admin/components/hatchSetupFormPrimitives';
import { cn } from '@/lib/utils';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

const EXAMPLE_OBJECTIONS = ['Too expensive', 'We already have a tool', 'Not the right time'];
const EXAMPLE_SCENARIOS = ['Inbound demo request', 'Cold follow-up', 'Renewal conversation'];

export default function ProductContextPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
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
    return (
      <div className="py-10">
        <HatchFullPageSkeleton page="Product context" detail="loading messaging and scenario configuration" />
      </div>
    );
  }

  return (
    <div className="w-full">
      <header className="mb-6 grid gap-6 lg:mb-8 lg:grid-cols-[2fr_minmax(0,1fr)] lg:items-end lg:gap-8">
        <div className="space-y-2">
          <ChapterLabel>Chapter two</ChapterLabel>
          <SetupHeadline>Product &amp; messaging</SetupHeadline>
          <p className="max-w-xl text-sm font-normal leading-snug text-muted-foreground">
            Help us understand what you sell and how you position it.
          </p>
        </div>
        <SetupChapterProgressBars activeIndex={1} className="lg:max-w-[200px] lg:justify-self-end" />
      </header>

      <div className="mb-6 lg:max-w-4xl">
        <SetupAiCoachBanner>{productCoachInsight}</SetupAiCoachBanner>
      </div>

      <div className="p-0 sm:p-0">
        {error ? (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-6">
            <div className="border-l-[3px] border-[var(--sn-red)]/70 pl-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Narrative</p>
              <p className="mt-2 text-[13px] font-normal leading-relaxed text-foreground">
                {productDescription.trim()
                  ? productDescription
                  : 'Describe your product or service in a few sentences—what it does, who it’s for, and the outcome buyers get.'}
              </p>
            </div>
            <div className="border-l-[3px] border-border pl-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Value story</p>
              <p
                className={cn(
                  'mt-2 text-[13px] font-normal leading-relaxed',
                  coreValueProposition.trim() ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {coreValueProposition.trim()
                  ? coreValueProposition
                  : 'Your core value proposition will appear here—why customers choose you over alternatives.'}
              </p>
            </div>
          </div>

          <div className="space-y-8">
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Common objections
                </label>
                <HatchSetupAiActionButton label="Generate" loading={false} onClick={pullObjectionsFromDna} />
              </div>
              <PillTagGroup>
                {EXAMPLE_OBJECTIONS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      if (commonObjections.includes(ex) || commonObjections.length >= 15) return;
                      setCommonObjections([...commonObjections, ex]);
                    }}
                    className="inline-flex rounded-[20px] border border-dashed border-border bg-muted/40 px-[14px] py-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:bg-muted/20"
                  >
                    {ex}
                  </button>
                ))}
                {commonObjections.map((o, i) => (
                  <PillTag key={`${o}-${i}`} onRemove={() => setCommonObjections(commonObjections.filter((_, j) => j !== i))}>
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
            </section>

            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Buying scenarios
                </label>
              </div>
              <PillTagGroup>
                {EXAMPLE_SCENARIOS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      if (commonBuyingScenarios.includes(ex) || commonBuyingScenarios.length >= 15) return;
                      setCommonBuyingScenarios([...commonBuyingScenarios, ex]);
                    }}
                    className="inline-flex rounded-[20px] border border-dashed border-border bg-muted/40 px-[14px] py-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:bg-muted/20"
                  >
                    {ex}
                  </button>
                ))}
                {commonBuyingScenarios.map((o, i) => (
                  <PillTag
                    key={`${o}-${i}`}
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
            </section>
          </div>
        </div>

        <div className="mt-8 space-y-4 border-t border-border pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Edit narrative</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-sm font-semibold tracking-tight text-foreground">What you sell</span>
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
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-sm font-semibold tracking-tight text-foreground">Core value proposition</span>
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
              />
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between">
          <Button variant="outline" asChild>
            <Link href={paths.dna}>Back</Link>
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !productDescription.trim() || !coreValueProposition.trim()}
          >
            {saving ? (
              <span className="sn-sk-circle mr-2 inline-block h-4 w-4 shrink-0" aria-hidden />
            ) : null}
            {saving ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );
}
