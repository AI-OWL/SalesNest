'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Headphones, MoreVertical, Trash2 } from 'lucide-react';
import {
  deleteAdminTrainingScenario,
  fetchAdminTrainingScenarios,
  type AdminAssignedScenarioRow,
} from '@/features/hatch-admin/api';
import { LibraryCourseSearchInput } from '@/components/library/LibraryCourseListToolbar';
import { CourseCardHero } from '@/components/library/CourseCardHero';
import { ProjectCard } from '@/components/ui/project-card';
import { LibraryPrimaryCtaLink } from '@/components/library/libraryPrimaryCta';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export const ADMIN_TRAINING_SCENARIOS_QUERY_KEY = ['admin-training-scenarios'] as const;

export function LibraryTrainingScenariosSection() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY,
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarios();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load scenarios');
      return res.data.scenarios;
    },
  });

  const scenarios = listQuery.data ?? [];
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scenarios;
    return scenarios.filter((s) => {
      const hay = `${s.title} ${s.persona_name} ${s.description ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [scenarios, searchQuery]);

  const removeMutation = useMutation({
    mutationFn: async (scenarioId: string) => {
      const res = await deleteAdminTrainingScenario(scenarioId);
      if (res.error) throw new Error(res.error);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY }),
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="flex flex-col gap-4 px-8 pt-3 pb-14">
      {scenarios.length > 0 ? (
        <LibraryCourseSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search scenarios…"
          className="w-full lg:max-w-sm lg:flex-none"
        />
      ) : null}

      {error ? (
        <p
          className="rounded-lg border px-3 py-2 text-[13px] font-medium"
          style={{ borderColor: 'var(--line2)', background: 'var(--rt)', color: 'var(--r)' }}
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {listQuery.isPending ? (
        <div className="flex min-h-[min(420px,70dvh)] flex-1 items-center justify-center py-12" aria-busy="true">
          <RouteMorphLoading label="Loading scenarios" variant="embedded" />
        </div>
      ) : scenarios.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-14 text-center sm:px-10 sm:py-16"
          role="status"
        >
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
            <Headphones className="size-6 text-[color:var(--blue)]" aria-hidden />
          </div>
          <h3 className="text-[16px] font-semibold tracking-tight text-[color:var(--t1)]">No scenarios yet</h3>
          <p className="mx-auto mt-2 max-w-[44ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            Create a voice practice scenario and assign it to teammates. It shows up first on their Practice page.
          </p>
          <LibraryPrimaryCtaLink href="/training/scenarios/new" size="lg" showChevron className="mt-6 min-w-[220px]">
            Create your first scenario
          </LibraryPrimaryCtaLink>
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-11 text-center"
          role="status"
        >
          <p className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">No scenarios match your search</p>
          <button
            type="button"
            className="mt-4 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
            onClick={() => setSearchQuery('')}
          >
            Clear search
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((row) => (
            <li key={row.id} className="min-w-0 list-none">
              <ScenarioLibraryCard
                row={row}
                onRemove={() => {
                  if (window.confirm(`Remove “${row.title}”?`)) {
                    removeMutation.mutate(row.id);
                  }
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScenarioLibraryCard({
  row,
  onRemove,
}: {
  row: AdminAssignedScenarioRow;
  onRemove: () => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const href = `/training/scenarios/${encodeURIComponent(row.id)}`;
  const done = row.assignees.filter((a) => a.completed).length;
  const meta = [
    row.persona_name,
    `${row.assignees.length} assigned`,
    done > 0 ? `${done} done` : null,
    (row.difficulty || 'medium').replace(/_/g, ' '),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ProjectCard
      className="h-full"
      headerClassName="!aspect-auto h-[112px]"
      headerSlot={<CourseCardHero icon={Headphones} />}
      title={row.title}
      meta={meta}
      description={row.description?.trim() || `Practice with ${row.persona_name}.`}
      link={href}
      linkText="View scenario"
      onClick={() => router.push(href)}
      headerOverlay={
        <div className="flex items-start justify-end">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border border-[color:var(--line2)]',
                  'bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] text-[color:var(--t1)] shadow-sm backdrop-blur-md',
                  'opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100',
                  menuOpen && 'opacity-100',
                )}
                aria-label="Scenario options"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="z-50 w-40 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)]"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenuItem asChild>
                <Link href={href} className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  View details
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                <Trash2 className="size-3.5" />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      }
    />
  );
}
