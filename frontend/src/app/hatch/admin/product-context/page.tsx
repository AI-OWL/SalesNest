'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { postHatchImproveText } from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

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

  const handleSave = async () => {
    clearError();
    if (!productDescription.trim() || !coreValueProposition.trim()) return;
    const success = await saveHatchConfig({
      product_description: productDescription,
      core_value_proposition: coreValueProposition,
      common_objections: commonObjections,
      common_buying_scenarios: commonBuyingScenarios,
    });
    if (success) {
      router.push(paths.configure);
    }
  };

  const pullObjectionsFromDna = () => {
    const fromAi = companyDna?.ai_generated_objections?.map((o) => o.objection) || [];
    const merged = [...new Set([...commonObjections, ...fromAi])];
    setCommonObjections(merged.slice(0, 15));
  };

  if (loading && !hatchConfig) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Product & Messaging Context
        </h1>
        <p className="text-muted-foreground mt-1">
          Help us understand what you sell and how you position it.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="product_description">What are you selling? *</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={improving !== null || !productDescription.trim()}
              onClick={async () => {
                setImproving('product');
                const res = await postHatchImproveText({
                  text: productDescription.trim(),
                  context: 'Product & messaging — what we sell',
                });
                setImproving(null);
                if (res.data?.improved) setProductDescription(res.data.improved);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {improving === 'product' ? '…' : 'Improve with AI'}
            </Button>
          </div>
          <textarea
            id="product_description"
            value={productDescription}
            onChange={(e) => setProductDescription(e.target.value)}
            placeholder="Describe your product or service..."
            rows={4}
            className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="core_value_proposition">Core Value Proposition *</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={improving !== null || !coreValueProposition.trim()}
              onClick={async () => {
                setImproving('value');
                const res = await postHatchImproveText({
                  text: coreValueProposition.trim(),
                  context: 'Core value proposition for buyers',
                });
                setImproving(null);
                if (res.data?.improved) setCoreValueProposition(res.data.improved);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {improving === 'value' ? '…' : 'Improve with AI'}
            </Button>
          </div>
          <textarea
            id="core_value_proposition"
            value={coreValueProposition}
            onChange={(e) => setCoreValueProposition(e.target.value)}
            placeholder="What's the main value you deliver to customers?"
            rows={3}
            className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Common Objections Your Reps Face</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              onClick={pullObjectionsFromDna}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate from DNA
            </Button>
          </div>
          <DynamicListInput
            items={commonObjections}
            onChange={setCommonObjections}
            placeholder='e.g., "Too expensive", "We already have a solution"'
            maxItems={15}
          />
        </div>

        <div className="space-y-2">
          <Label>Common Buying Scenarios</Label>
          <DynamicListInput
            items={commonBuyingScenarios}
            onChange={setCommonBuyingScenarios}
            placeholder='e.g., "Inbound demo request", "Cold outreach follow-up"'
            maxItems={15}
          />
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button
          onClick={handleSave}
          disabled={
            saving ||
            !productDescription.trim() ||
            !coreValueProposition.trim()
          }
        >
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : null}
          {saving ? 'Saving...' : 'Save & Continue'}
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push(paths.dna)}
        >
          Back
        </Button>
      </div>
    </div>
  );
}
