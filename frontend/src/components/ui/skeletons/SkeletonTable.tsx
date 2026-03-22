import { SkeletonBase } from './SkeletonBase';

type SkeletonTableProps = {
  rows?: number;
  columns: number;
  showHeader?: boolean;
};

export function SkeletonTable({
  rows = 5,
  columns,
  showHeader = true,
}: SkeletonTableProps) {
  return (
    <div className="rounded-xl border border-border overflow-hidden">
      {showHeader ? (
        <div className="grid gap-3 p-4 border-b border-border" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, i) => (
            <SkeletonBase key={`h-${i}`} height={12} width="65%" />
          ))}
        </div>
      ) : null}
      <div className="p-4 space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={`r-${r}`} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((__, c) => (
              <SkeletonBase key={`c-${r}-${c}`} height={14} width={c === 0 ? '50%' : '80%'} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
