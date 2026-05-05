import { InteractiveLogsTable } from '@/components/ui/interactive-logs-table-shadcnui';

export default function InteractiveLogsLabPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-8">
      <div className="h-[min(720px,85vh)] w-full max-w-5xl overflow-hidden rounded-2xl border border-border shadow-lg">
        <InteractiveLogsTable variant="page" className="h-full max-h-full" />
      </div>
    </div>
  );
}
