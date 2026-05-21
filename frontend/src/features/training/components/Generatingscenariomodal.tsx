import { Check } from 'lucide-react';

interface GeneratingScenarioModalProps {
  isOpen: boolean;
}

export function GeneratingScenarioModal({ isOpen }: GeneratingScenarioModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-card rounded-[24px] p-12 max-w-md w-full mx-4 text-center shadow-2xl">
        {/* Animated Spinner */}
        <div className="mb-6 flex justify-center">
          <div className="w-16 h-16 relative">
            <div className="absolute inset-0 border-4 border-primary/20 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-emerald-500/25 border-t-emerald-500 rounded-full animate-spin"></div>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-primary mb-3">
          GENERATING SCENARIO
        </h2>

        <p className="text-muted-foreground mb-8">
          Hatch is creating your personalized training session...
        </p>

        <div className="space-y-3 text-left">
          <div className="flex items-center gap-3 text-sm text-foreground">
            <Check className="w-5 h-5 text-green-500" />
            <span>Analyzing customer profile</span>
          </div>
          <div className="flex items-center gap-3 text-sm text-foreground">
            <Check className="w-5 h-5 text-green-500" />
            <span>Generating research insights</span>
          </div>
          <div className="flex items-center gap-3 text-sm text-foreground">
            <Check className="w-5 h-5 text-green-500" />
            <span>Preparing objection scenarios</span>
          </div>
        </div>
      </div>
    </div>
  );
}