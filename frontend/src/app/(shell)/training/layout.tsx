/**
 * Unified canvas for all /training/* routes (hub, prep, live call, results, transcript).
 * Dark: #161c2d and aligned HSL tokens — see `.sn-training-canvas` in globals.css.
 */
export default function TrainingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sn-training-canvas flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="sn-v3-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
        {children}
      </div>
    </div>
  );
}
