'use client';

import { useQuery } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';

/** The workspace's roleplay guidelines, shown wherever someone creates a scenario. */
export function GuidelinesNote({ rules }: { rules: string[] }) {
  if (!rules.length) return null;
  return (
    <details className="shrink-0 rounded-lg border border-[color:var(--line2)] text-[12px] text-[color:var(--t2)]">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 transition-colors hover:bg-[color:var(--s3)] [&::-webkit-details-marker]:hidden">
        <ListChecks className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">Follows your workspace’s {rules.length === 1 ? 'roleplay guideline' : `${rules.length} roleplay guidelines`}</span>
        <span className="font-medium text-[color:var(--blue)]">View</span>
      </summary>
      <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pb-3 pl-8 pr-3">
        {rules.map((r) => <li key={r} className="break-words">{r}</li>)}
      </ul>
    </details>
  );
}

export function WorkspaceGuidelines() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({
    queryKey: ['roleplay-guidelines', userId],
    queryFn: async () => (await api.get<{ guidelines: string[] }>('/api/playground/guidelines')).data?.guidelines ?? [],
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
  return <GuidelinesNote rules={data ?? []} />;
}
