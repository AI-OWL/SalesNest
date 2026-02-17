'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';

export default function ProductContextPage() {
  const router = useRouter();
  const {
    hatchConfig,
    loading,
    saving,
    error,
    fetchHatchConfig,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [productDescription, setProductDescription] = useState('');
  const [coreValueProposition, setCoreValueProposition] = useState('');
  const [commonObjections, setCommonObjections] = useState<string[]>([]);
  const [commonBuyingScenarios, setCommonBuyingScenarios] = useState<string[]>([]);

  useEffect(() => {
    fetchHatchConfig();
  }, [fetchHatchConfig]);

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
      router.push('/hatch/admin/training-structure');
    }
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
          <Label htmlFor="product_description">What are you selling? *</Label>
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
          <Label htmlFor="core_value_proposition">Core Value Proposition *</Label>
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
          <Label>Common Objections Your Reps Face</Label>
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
          onClick={() => router.push('/hatch/admin/sales-outcomes')}
        >
          Back
        </Button>
      </div>
    </div>
  );
}
