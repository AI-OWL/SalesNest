'use client';

import { CheckCircle2, ChevronRight, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CourseCardHero } from '@/components/library/CourseCardHero';
import {
  REP_HOME_CARD_BTN,
  REP_HOME_CARD_BTN_SECONDARY,
  REP_HOME_MUTED_TEXT,
} from '@/features/home/repHomePageChrome';
import {
  isEnrollmentCompleted,
  resolveRepHomeProgramCardLearnAction,
  type RepHomeEnrolledCourse,
} from '@/features/home/repHomeEnrolledCourses';
import { RoadPathEndMarker } from '@/features/hatch-learning/components/roadPathMarkers';

type PathStatus = 'completed' | 'active' | 'locked';

function resolveCoursePathStatus(
  item: RepHomeEnrolledCourse,
  allItems: RepHomeEnrolledCourse[],
): PathStatus {
  if (isEnrollmentCompleted(item.enrollmentStatus)) return 'completed';
  const nextIncomplete = allItems.find((c) => !isEnrollmentCompleted(c.enrollmentStatus));
  return item.course.id === nextIncomplete?.course.id ? 'active' : 'locked';
}

function buildSnakeOrder(n: number, cols: number) {
  const ordered: number[] = [];
  for (let rowStart = 0, row = 0; rowStart < n; rowStart += cols, row += 1) {
    const rowItems = Array.from(
      { length: Math.min(cols, n - rowStart) },
      (_, offset) => rowStart + offset,
    );
    if (row % 2 === 1) rowItems.reverse();
    ordered.push(...rowItems);
  }
  return ordered;
}

function buildRoadPath(displayCount: number, cardHeight: number, gapY: number) {
  const rowCount = Math.max(1, Math.ceil(displayCount / 3));
  const totalHeight = cardHeight * rowCount + gapY * (rowCount - 1);
  const arcRy = (cardHeight + gapY) / 2;
  const pathLeft = 52;
  const pathRight = 805;
  const pathInnerLeft = 150;
  const pathEndRight = 892;
  const startX = pathLeft;
  const startY = -128;
  let finishX = pathEndRight;
  let finishY = 0;
  let roadPathStr = '';

  for (let i = 0; i < rowCount; i++) {
    const isLastRow = i === rowCount - 1;
    const y = cardHeight / 2 + i * (cardHeight + gapY);
    const nextY = y + cardHeight + gapY;
    const isLeftToRight = i % 2 === 0;

    if (i === 0) {
      roadPathStr += `M ${startX} ${startY} L ${pathLeft} ${y} `;
    }

    if (isLeftToRight) {
      if (isLastRow) {
        finishX = pathEndRight;
        finishY = y + cardHeight / 2 + 60;
        roadPathStr += `H ${finishX} L ${finishX} ${finishY}`;
      } else {
        roadPathStr += `H ${pathRight} A 85 ${arcRy} 0 0 1 ${pathRight} ${nextY} `;
      }
    } else if (isLastRow) {
      finishX = pathLeft;
      finishY = y + cardHeight / 2 + 60;
      roadPathStr += `H ${finishX} L ${finishX} ${finishY}`;
    } else {
      roadPathStr += `H ${pathInnerLeft} A 85 ${arcRy} 0 0 0 ${pathInnerLeft} ${nextY} `;
    }
  }

  return { roadPathStr, totalHeight, startX, startY, finishX, finishY };
}

type RepHomeCoursesPathGridProps = {
  courses: RepHomeEnrolledCourse[];
  allCourses: RepHomeEnrolledCourse[];
  showRoad?: boolean;
  /** 0-based index of the first card (for paginated lists). */
  cardNumberOffset?: number;
  /** Opens the first module on the path (after setting active enrollment). */
  onLearnCourse: (enrollmentId: string, courseId: string, moduleId: string) => void;
  onViewCourseDetails: (courseId: string) => void;
};

export function RepHomeCoursesPathGrid({
  courses,
  allCourses,
  showRoad = true,
  cardNumberOffset = 0,
  onLearnCourse,
  onViewCourseDetails,
}: RepHomeCoursesPathGridProps) {
  const cardHeight = 340;
  const gapY = showRoad ? 56 : 36;
  const count = courses.length;
  const display = buildSnakeOrder(count, 3);

  const nextIncompleteIndex = allCourses.findIndex(
    (c) => !isEnrollmentCompleted(c.enrollmentStatus),
  );
  const nextIncompleteDisplayIndex = courses.findIndex(
    (c) => !isEnrollmentCompleted(c.enrollmentStatus),
  );

  const activePathPct =
    display.length > 0
      ? nextIncompleteDisplayIndex >= 0
        ? (Math.min(nextIncompleteDisplayIndex + 0.5, display.length) / display.length) * 100
        : 100
      : 0;

  const { roadPathStr, totalHeight, startX, startY, finishX, finishY } = buildRoadPath(
    display.length,
    cardHeight,
    gapY,
  );

  return (
    <div
      className={cn(
        'relative isolate',
        showRoad && 'mx-auto mt-[160px] mb-[100px] w-full max-w-[1080px]',
      )}
    >
      {showRoad && count > 0 ? (
        <div
          className="pointer-events-none absolute inset-0 z-0 hidden lg:block"
          style={{ overflow: 'visible' }}
          aria-hidden
        >
          <svg
            className="h-full w-full"
            viewBox={`0 0 1000 ${totalHeight}`}
            preserveAspectRatio="none"
            style={{ overflow: 'visible' }}
          >
            <defs>
              <filter id="repCourseRoadBlur" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="4" />
              </filter>
            </defs>
            <path
              d={roadPathStr}
              fill="none"
              stroke="color-mix(in oklab, var(--t3) 45%, transparent)"
              strokeWidth="42"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.12"
              filter="url(#repCourseRoadBlur)"
            />
            <path
              d={roadPathStr}
              fill="none"
              stroke="color-mix(in oklab, var(--t3) 50%, var(--s3))"
              strokeWidth="26"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.4"
            />
            <path
              d={roadPathStr}
              fill="none"
              stroke="color-mix(in oklab, var(--blue) 55%, var(--s3))"
              strokeWidth="26"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${activePathPct} 100`}
              pathLength={100}
              opacity="0.55"
            />
            <path
              d={roadPathStr}
              fill="none"
              stroke="color-mix(in oklab, var(--t1) 55%, transparent)"
              strokeWidth="2.5"
              strokeDasharray="16 10"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.5"
            />

            <circle
              cx={startX}
              cy={startY}
              r="28"
              fill="none"
              stroke="color-mix(in oklab, var(--blue) 60%, transparent)"
              strokeWidth="8"
              opacity="0.3"
            />
            <circle
              cx={startX}
              cy={startY}
              r="20"
              fill="color-mix(in oklab, var(--blue) 22%, var(--s2))"
              stroke="color-mix(in oklab, var(--blue) 75%, transparent)"
              strokeWidth="2"
            />
            <text
              x={startX}
              y={startY + 5}
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill="color-mix(in oklab, var(--blue) 95%, white)"
              fontFamily="monospace"
            >
              S
            </text>
            <text
              x={startX}
              y={startY + 32}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="color-mix(in oklab, var(--blue) 80%, white)"
              fontFamily="monospace"
              letterSpacing="0.1em"
            >
              START
            </text>

            <RoadPathEndMarker cx={finishX} cy={finishY} />
            <text
              x={finishX}
              y={finishY + 32}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="color-mix(in oklab, var(--blue-h) 75%, var(--t2))"
              fontFamily="monospace"
              letterSpacing="0.1em"
            >
              END
            </text>
          </svg>
        </div>
      ) : null}

      <div
        className={cn(
          'relative z-10 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
          showRoad
            ? 'gap-5 gap-y-10 sm:gap-6 sm:gap-y-14 lg:grid-cols-3 lg:gap-x-12 lg:gap-y-14'
            : 'gap-5 gap-y-8 sm:gap-6 lg:grid-cols-4 lg:gap-8',
        )}
      >
        {display.map((index, pathIndex) => {
          const item = courses[index];
          if (!item) return null;

          const { course, enrollmentId } = item;
          const status = resolveCoursePathStatus(item, allCourses);
          const isLocked = status === 'locked';
          const isActive = status === 'active';
          const isCompleted = status === 'completed';
          const audTag = course.library_audience?.trim() ?? '';

          const pathStatus: 'completed' | 'active' | 'locked' = isCompleted
            ? 'completed'
            : isLocked
              ? 'locked'
              : 'active';
          const learnAction = resolveRepHomeProgramCardLearnAction(item, pathStatus);

          return (
            <article
              key={`${enrollmentId}-${course.id}`}
              className={cn(
                'group relative flex h-[340px] w-full flex-col overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]',
                'shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-[border-color,box-shadow] duration-200',
                'hover:border-[color:color-mix(in_oklab,var(--bb)_50%,var(--line2))] hover:shadow-[0_4px_16px_rgba(0,0,0,0.24)]',
                showRoad && 'max-w-[300px] justify-self-center',
                isActive && 'ring-1 ring-[color:var(--bb)]',
                isLocked && 'opacity-[0.92]',
              )}
            >
              {/* Header — hero + title on one surface */}
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="absolute inset-x-0 top-0 z-[2] flex items-start justify-between gap-2 px-3.5 pt-3.5">
                  {showRoad ? (
                    <span className={cn('font-mono text-[10px] font-semibold tabular-nums tracking-widest', REP_HOME_MUTED_TEXT)}>
                      {String(pathIndex + 1 + cardNumberOffset).padStart(2, '0')}
                    </span>
                  ) : audTag ? (
                    <span className={cn('max-w-[55%] truncate text-[10px] font-medium uppercase tracking-wide', REP_HOME_MUTED_TEXT)}>
                      {audTag}
                    </span>
                  ) : (
                    <span />
                  )}
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                      <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                      Done
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s2)]/90 px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                      <span className="size-1.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                      Active
                    </span>
                  ) : null}
                </div>

                <div className="relative min-h-[9rem] flex-1">
                  <CourseCardHero
                    audienceTag={audTag || null}
                    prominent
                    unifiedSurface
                    className="absolute inset-0 h-full w-full"
                  />
                </div>

                <div className="relative z-[2] shrink-0 px-4 pb-3.5 pt-1">
                  <h3
                    className="line-clamp-3 text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]"
                    title={course.title}
                  >
                    {course.title}
                  </h3>
                </div>
              </div>

              {/* Footer — compact actions */}
              <div className="flex shrink-0 flex-col gap-2 border-t border-[color:var(--line2)] px-3.5 py-3">
                <button
                  type="button"
                  disabled={learnAction.disabled}
                  className={cn(
                    REP_HOME_CARD_BTN,
                    'h-8 w-full text-[12px] disabled:cursor-not-allowed disabled:opacity-50',
                  )}
                  onClick={() => {
                    if (learnAction.disabled || !learnAction.moduleId) return;
                    onLearnCourse(enrollmentId, course.id, learnAction.moduleId);
                  }}
                >
                  <Play className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />
                  {learnAction.label}
                </button>
                <button
                  type="button"
                  className={cn(REP_HOME_CARD_BTN_SECONDARY, 'h-8 w-full text-[12px]')}
                  onClick={() => onViewCourseDetails(course.id)}
                >
                  View course
                  <ChevronRight className="size-3 opacity-70" strokeWidth={2} aria-hidden />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}