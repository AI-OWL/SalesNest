'use client';

import { CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CourseCardHero } from '@/components/library/CourseCardHero';
import {
  isEnrollmentCompleted,
  resolveRepHomeProgramModuleCount,
  type RepHomeEnrolledCourse,
} from '@/features/home/repHomeEnrolledCourses';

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
  onOpenCourse: (enrollmentId: string, courseId: string) => void;
  /** Locked cards open course detail without changing active enrollment (view-only). */
  onViewCourseDetails?: (courseId: string) => void;
};

export function RepHomeCoursesPathGrid({
  courses,
  allCourses,
  showRoad = true,
  cardNumberOffset = 0,
  onOpenCourse,
  onViewCourseDetails,
}: RepHomeCoursesPathGridProps) {
  const cardHeight = 220;
  const gapY = showRoad ? 48 : 36;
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
              stroke="color-mix(in oklab, var(--t1) 20%, transparent)"
              strokeWidth="30"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.15"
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

            <circle
              cx={finishX}
              cy={finishY}
              r="28"
              fill="none"
              stroke="color-mix(in oklab, var(--g) 60%, transparent)"
              strokeWidth="8"
              opacity="0.3"
            />
            <circle
              cx={finishX}
              cy={finishY}
              r="20"
              fill="color-mix(in oklab, var(--g) 22%, var(--s2))"
              stroke="color-mix(in oklab, var(--g) 75%, transparent)"
              strokeWidth="2"
            />
            <rect
              x={finishX - 9}
              y={finishY - 9}
              width="9"
              height="9"
              fill="color-mix(in oklab, var(--g) 95%, white)"
              rx="1"
            />
            <rect x={finishX} y={finishY - 9} width="9" height="9" fill="none" />
            <rect x={finishX - 9} y={finishY} width="9" height="9" fill="none" />
            <rect
              x={finishX}
              y={finishY}
              width="9"
              height="9"
              fill="color-mix(in oklab, var(--g) 95%, white)"
              rx="1"
            />
            <text
              x={finishX}
              y={finishY + 32}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="color-mix(in oklab, var(--g) 80%, white)"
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
            ? 'gap-4 gap-y-8 sm:gap-5 sm:gap-y-10 lg:grid-cols-3 lg:gap-x-10 lg:gap-y-16'
            : 'gap-4 gap-y-6 sm:gap-5 lg:grid-cols-4 lg:gap-6',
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
          const modCount = resolveRepHomeProgramModuleCount(item);
          const audTag = course.library_audience?.trim() ?? '';

          const numberColor = isCompleted
            ? 'text-[color:var(--g)]'
            : isActive
              ? 'text-[color:var(--blue)]'
              : 'text-[color:var(--t3)]';

          const openCourse = () => {
            if (isLocked && onViewCourseDetails) {
              onViewCourseDetails(course.id);
            } else {
              onOpenCourse(enrollmentId, course.id);
            }
          };

          return (
            <article
              key={`${enrollmentId}-${course.id}`}
              className={cn(
                'group relative flex w-full flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
                'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
                showRoad && 'max-w-[292px] justify-self-center',
                'h-[220px]',
                isActive && 'ring-1 ring-[color:var(--bb)]',
                isLocked && 'opacity-90',
              )}
            >
              <div className="relative h-[100px] w-full shrink-0 overflow-hidden">
                <CourseCardHero audienceTag={audTag || null} className="h-full" />
                <span
                  className={cn(
                    'absolute left-3 top-2.5 z-[2] font-mono text-[10px] font-bold tracking-[0.18em]',
                    numberColor,
                  )}
                >
                  {String(pathIndex + 1 + cardNumberOffset).padStart(2, '0')}
                </span>
                <div className="absolute right-2.5 top-2.5 z-[2]">
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--g)] backdrop-blur-sm">
                      <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.5} />
                      Done
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--bb)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--blue)] backdrop-blur-sm">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--blue)] opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--blue)]" />
                      </span>
                      Current
                    </span>
                  ) : isLocked ? (
                    <span className="inline-flex items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 p-1 backdrop-blur-sm">
                      <Lock className="h-2.5 w-2.5 text-[color:var(--t3)]" strokeWidth={2} />
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
                <div>
                  <p
                    className={cn(
                      'line-clamp-2 text-[13px] font-semibold leading-snug tracking-[-0.015em]',
                      isLocked ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {course.title}
                  </p>
                  <p className="mt-1 line-clamp-1 text-[11.5px] text-[color:var(--t2)]">
                    {modCount} module{modCount === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCourse}
                  className={cn(
                    'mt-1 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border text-[12px] font-semibold transition-colors',
                    isActive
                      ? 'border-[color:var(--bb)] bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:border-[color:var(--bb)] hover:text-[color:var(--blue)]',
                  )}
                >
                  View course
                  <ChevronRight className="size-3.5 opacity-70" aria-hidden />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
