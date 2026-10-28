'use client';

import { cn } from '@/lib/utils';
import { LibraryCourseGridCard } from '@/components/library/LibraryCourseGridCard';
import {
  courseOutlineIsPlanned,
  resolveLibraryCourseModuleOutline,
} from '@/lib/library/resolveCourseModuleOutline';
import {
  isEnrollmentCompleted,
  isEnrollmentPreviousProgram,
  resolveRepHomeProgramCardLearnAction,
  resolveRepHomeProgramCardProgress,
  resolveRepHomeProgramModuleCount,
  type RepHomeEnrolledCourse,
  type RepHomeProgramCardPathStatus,
} from '@/features/home/repHomeEnrolledCourses';
import { RoadPathEndMarker } from '@/features/hatch-learning/components/roadPathMarkers';
import { setStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import { useAuthStore } from '@/store/authStore';

function resolveCoursePathStatus(item: RepHomeEnrolledCourse): RepHomeProgramCardPathStatus {
  if (isEnrollmentCompleted(item)) return 'completed';
  // Legacy reassignment rows only — not a cross-course lock on other assigned programs.
  if (isEnrollmentPreviousProgram(item)) return 'previous';
  // Each assigned course is independently startable / continuable.
  return 'active';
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
  showRoad?: boolean;
  /** 0-based index of the first card (for paginated lists). */
  cardNumberOffset?: number;
  /** Opens the first module on the path (after setting active enrollment). */
  onLearnCourse: (enrollmentId: string, courseId: string, moduleId: string) => void;
};

export function RepHomeCoursesPathGrid({
  courses,
  showRoad = true,
  cardNumberOffset = 0,
  onLearnCourse,
}: RepHomeCoursesPathGridProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const cardHeight = 420;
  const gapY = showRoad ? 56 : 36;
  const count = courses.length;
  const display = showRoad ? buildSnakeOrder(count, 3) : courses.map((_, i) => i);

  const nextIncompleteDisplayIndex = courses.findIndex(
    (c) => !isEnrollmentCompleted(c) && !isEnrollmentPreviousProgram(c),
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

  const renderCard = (item: RepHomeEnrolledCourse, pathIndex: number) => {
    const { course, enrollmentId } = item;
    const pathStatus = resolveCoursePathStatus(item);
    const learnAction = resolveRepHomeProgramCardLearnAction(item, pathStatus);
    const progress = resolveRepHomeProgramCardProgress(item);
    const moduleOutline = resolveLibraryCourseModuleOutline(course);
    const moduleCount = resolveRepHomeProgramModuleCount(item);

    return (
      <LibraryCourseGridCard
        course={course}
        moduleCount={moduleCount}
        moduleOutline={moduleOutline}
        outlineIsPlanned={courseOutlineIsPlanned(course)}
        variant="rep"
        onOpenCourse={() => {
          if (userId) setStoredRepHomeEnrollmentId(userId, enrollmentId);
        }}
        enrollment={{
          pathStatus,
          learnLabel: learnAction.label,
          learnDisabled: learnAction.disabled,
          progressLabel: progress.modulesLabel,
          pathNumber: showRoad
            ? String(pathIndex + 1 + cardNumberOffset).padStart(2, '0')
            : undefined,
          onLearn: () => {
            if (learnAction.disabled || !learnAction.moduleId) return;
            onLearnCourse(enrollmentId, course.id, learnAction.moduleId);
          },
        }}
      />
    );
  };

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
              y={startY - 40}
              textAnchor="middle"
              fontSize="11"
              fontWeight="800"
              fill="color-mix(in oklab, var(--blue) 85%, var(--t1))"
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

      {showRoad ? (
        <div className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-x-12 lg:gap-y-14">
          {display.map((index, pathIndex) => {
            const item = courses[index];
            if (!item) return null;
            return (
              <div
                key={`${item.enrollmentId}-${item.course.id}`}
                className="min-w-0 max-w-[340px] justify-self-center"
              >
                {renderCard(item, pathIndex)}
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="relative z-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {courses.map((item, pathIndex) => (
            <li key={`${item.enrollmentId}-${item.course.id}`} className="min-w-0 list-none">
              {renderCard(item, pathIndex)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
