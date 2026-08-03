import { cn } from '@/lib/utils';

export type CourseJourneyModule = {
  id: string;
  title: string;
  startPct: number;
  avgMin: number;
  avgScore: number;
  friction: 'high' | null;
  dropToNext: number | null;
};

type Props = {
  surfaceClassName: string;
  courseTitle: string;
  overallCompletion: number;
  modules: CourseJourneyModule[];
  /** When set, replaces the default cohort-oriented explainer under the title. */
  detailCaption?: string;
};

function statBlock(label: string, value: string) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-medium uppercase tracking-[0.07em] text-[color:var(--t3)]">{label}</p>
      <p className="mt-1 text-[15px] font-semibold leading-none tracking-[-0.02em] text-[color:var(--t1)] tabular-nums">{value}</p>
    </div>
  );
}

export function CourseModuleJourneyCard({
  surfaceClassName,
  courseTitle,
  overallCompletion,
  modules,
  detailCaption,
}: Props) {
  const frictionMod = modules.find((m) => m.friction === 'high');
  const lastIdx = modules.length - 1;

  return (
    <div className={cn(surfaceClassName, 'overflow-hidden')}>
      <div className="border-b border-[color:var(--line2)] px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Module journey</p>
            <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">{courseTitle}</h2>
            <p className="max-w-xl text-[12px] leading-relaxed text-[color:var(--t2)]">
              {detailCaption ??
                'Each card shows who reached that module, how long they spent, and rubric score. Between cards, negative percentages show attrition (learners who stop before the next module).'}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-1 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 sm:items-end">
            <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-[color:var(--t3)]">Course completion</span>
            <span className="text-[32px] font-semibold leading-none tracking-[-0.04em] text-[color:var(--t1)] tabular-nums">
              {overallCompletion}
              <span className="text-[20px] font-semibold text-[color:var(--t2)]">%</span>
            </span>
          </div>
        </div>
        {frictionMod ? (
          <div
            className="mt-4 rounded-[12px] border border-[color:color-mix(in_oklab,var(--r)_32%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-3.5 py-2.5 sm:px-4"
            role="status"
          >
            <p className="text-[12px] leading-snug text-[color:var(--t1)]">
              <span className="font-semibold text-[color:var(--r)]">Needs attention:</span>{' '}
              <span className="text-[color:var(--t2)]">{frictionMod.title}</span>
              <span className="text-[color:var(--t3)]"> , review content length, prerequisites, or assessments.</span>
            </p>
          </div>
        ) : null}
      </div>

      <div className="px-5 py-5 sm:px-6">
        <ol className="space-y-0">
          {modules.map((mod, idx) => {
            const isHigh = mod.friction === 'high';
            const drop = mod.dropToNext;
            const showConnector = drop != null && idx < lastIdx;
            const heavyDrop = drop != null && drop >= 28;

            return (
              <li key={mod.id}>
                <div className="flex gap-3 sm:gap-4">
                  <div className="flex shrink-0 flex-col items-center pt-1">
                    <span
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums tracking-tight',
                        isHigh
                          ? 'border-[color:color-mix(in_oklab,var(--r)_45%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))] text-[color:var(--r)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
                      )}
                      aria-hidden
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 pb-1">
                    <div
                      className={cn(
                        'rounded-[14px] border px-4 py-4 transition-[border-color,box-shadow] duration-200 sm:px-5 sm:py-4',
                        isHigh
                          ? 'border-[color:color-mix(in_oklab,var(--r)_38%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_6%,var(--s2))] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--r)_12%,transparent)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] hover:bg-[color:var(--s2)]',
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">{mod.title}</p>
                        </div>
                        <div className="shrink-0 sm:pt-0.5">
                          {isHigh ? (
                            <span className="inline-flex items-center rounded-full border border-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_14%,var(--s3))] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--r)]">
                              High friction
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-[color:color-mix(in_oklab,var(--g)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_10%,var(--s3))] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--g)]">
                              On track
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 grid max-w-lg grid-cols-3 gap-3 sm:gap-4">
                        {statBlock('Started', `${mod.startPct}%`)}
                        {statBlock('Avg time', `${mod.avgMin} min`)}
                        {statBlock('Avg score', String(mod.avgScore))}
                      </div>
                    </div>
                  </div>
                </div>

                {showConnector ? (
                  <div className="flex gap-3 sm:gap-4">
                    <div className="w-9 shrink-0" aria-hidden />
                    <div className="flex min-h-[2.75rem] flex-1 items-center py-1">
                      <div className="flex w-full max-w-lg items-center gap-3">
                        <div className="h-px flex-1 bg-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]" />
                        <p className="shrink-0 text-center text-[11px] tabular-nums">
                          <span
                            className={cn(
                              'font-semibold',
                              heavyDrop ? 'text-[color:var(--r)]' : 'text-[color:var(--t2)]',
                            )}
                          >
                            −{drop}%
                          </span>
                          <span className="block text-[10px] font-normal normal-case tracking-normal text-[color:var(--t3)]">
                            attrition before next
                          </span>
                        </p>
                        <div className="h-px flex-1 bg-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]" />
                      </div>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
