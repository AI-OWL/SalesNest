'use client';

import { cn } from '@/lib/utils';
import { GitBranch, Circle } from 'lucide-react';

type MindNode = { id: string; label: string; parent_id: string | null; tier?: number };

function parseMindMap(raw: unknown): { title: string; nodes: MindNode[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const nodesRaw = o.nodes;
  if (!Array.isArray(nodesRaw) || nodesRaw.length === 0) return null;
  const nodes: MindNode[] = [];
  for (const n of nodesRaw) {
    if (!n || typeof n !== 'object') continue;
    const r = n as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    const label = typeof r.label === 'string' ? r.label : '';
    if (!id || !label) continue;
    const parent_id =
      r.parent_id === null || r.parent_id === undefined
        ? null
        : typeof r.parent_id === 'string'
          ? r.parent_id
          : String(r.parent_id);
    const tier = typeof r.tier === 'number' ? r.tier : undefined;
    nodes.push({ id, label, parent_id, tier });
  }
  if (nodes.length === 0) return null;
  const title = typeof o.title === 'string' ? o.title : 'Research mind map';
  return { title, nodes };
}

function childrenOf(nodes: MindNode[], parent: string | null): MindNode[] {
  const kids = nodes.filter((n) => n.parent_id === parent);
  kids.sort((a, b) => a.label.localeCompare(b.label));
  return kids;
}

/** Nested items under a branch — tight tree lines, no full-width “pills”. */
function SubBranch({
  nodes,
  parentId,
  depth,
}: {
  nodes: MindNode[];
  parentId: string;
  depth: number;
}) {
  const kids = childrenOf(nodes, parentId);
  if (kids.length === 0) return null;

  return (
    <ul
      className={cn(
        'space-y-0',
        depth === 1 && 'mt-2 border-l-2 border-violet-500/25 pl-3 dark:border-violet-400/20',
        depth > 1 && 'ml-0 border-l border-border/50 pl-3',
      )}
    >
      {kids.map((n) => (
        <li key={n.id} className="relative pt-2 first:pt-0">
          {depth === 1 ? (
            <div className="absolute -left-[13px] top-[0.85rem] h-2 w-2 rounded-full border-2 border-violet-500/50 bg-background dark:border-violet-400/40" />
          ) : null}
          <p
            className={cn(
              'text-[13px] leading-snug text-foreground/90',
              depth === 1 && 'font-medium',
              depth > 1 && 'text-muted-foreground',
            )}
          >
            {n.label}
          </p>
          <SubBranch nodes={nodes} parentId={n.id} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}

function BranchCard({
  node,
  allNodes,
  accentIndex,
}: {
  node: MindNode;
  allNodes: MindNode[];
  accentIndex: number;
}) {
  const accents = [
    'border-l-[var(--sn-red)]/70 bg-gradient-to-b from-[var(--sn-red-soft)]/80 to-transparent dark:from-[var(--sn-red)]/12',
    'border-l-sky-500/70 bg-gradient-to-b from-sky-500/10 to-transparent dark:from-sky-500/14',
    'border-l-emerald-500/70 bg-gradient-to-b from-emerald-500/10 to-transparent dark:from-emerald-500/14',
    'border-l-amber-500/70 bg-gradient-to-b from-amber-500/10 to-transparent dark:from-amber-500/14',
    'border-l-violet-500/70 bg-gradient-to-b from-violet-500/10 to-transparent dark:from-violet-500/14',
    'border-l-cyan-500/70 bg-gradient-to-b from-cyan-500/10 to-transparent dark:from-cyan-500/14',
  ];
  const accent = accents[accentIndex % accents.length];

  return (
    <article
      className={cn(
        'flex min-h-[120px] flex-col rounded-2xl border border-border/60 bg-card/90 shadow-sm ring-1 ring-black/[0.03]',
        'dark:border-white/[0.08] dark:bg-[hsl(224_32%_12%)] dark:ring-white/[0.04]',
        'border-l-4 pl-0 transition-shadow hover:shadow-md',
        accent,
      )}
    >
      <div className="border-b border-border/40 px-4 py-3 dark:border-white/[0.06]">
        <p className="text-[13px] font-semibold leading-snug tracking-tight text-foreground">{node.label}</p>
      </div>
      <div className="flex-1 px-4 pb-4 pt-2">
        <SubBranch nodes={allNodes} parentId={node.id} depth={1} />
      </div>
    </article>
  );
}

export function ResearchMindMap({ mindMap }: { mindMap: unknown }) {
  const parsed = parseMindMap(mindMap);
  if (!parsed) return null;

  const root =
    parsed.nodes.find((n) => n.id === 'root') ?? parsed.nodes.find((n) => n.parent_id === null) ?? null;
  const rootId = root?.id ?? null;

  const primaryBranches = rootId ? childrenOf(parsed.nodes, rootId) : [];

  /** If the model didn’t use a root, show top-level orphans as branches. */
  const orphans = !rootId ? childrenOf(parsed.nodes, null) : [];
  const columns = primaryBranches.length > 0 ? primaryBranches : orphans;

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border border-border/60 bg-card shadow-lg',
        'dark:border-white/[0.07] dark:bg-[hsl(224_35%_10%)] dark:shadow-[0_24px_80px_-40px_rgba(0,0,0,0.75)]',
      )}
      aria-label="Strategy mind map"
    >
      {/* Ambient */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.55]"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(139,92,246,0.12), transparent 55%), radial-gradient(ellipse 60% 40% at 100% 100%, rgba(99,102,241,0.08), transparent 50%)',
        }}
        aria-hidden
      />

      <div className="relative border-b border-border/50 px-5 py-4 sm:px-6 sm:py-5 dark:border-white/[0.06]">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 shadow-sm ring-1 ring-violet-500/20 dark:bg-violet-500/20 dark:text-violet-200">
            <GitBranch className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700 dark:text-violet-300/95">
              Strategy mind map
            </p>
            <h3 className="mt-1 text-lg font-bold leading-tight tracking-tight text-foreground sm:text-xl">
              {parsed.title}
            </h3>
          </div>
        </div>

        {root ? (
          <div className="mt-5 flex justify-center sm:mt-6">
            <div
              className={cn(
                'relative max-w-2xl rounded-2xl border-2 border-primary/35 bg-gradient-to-br from-primary/[0.12] via-card to-violet-500/[0.08]',
                'px-6 py-4 text-center shadow-md ring-1 ring-primary/15',
                'dark:from-primary/20 dark:via-[hsl(224_30%_13%)] dark:to-violet-500/15 dark:ring-primary/25',
              )}
            >
              <div className="absolute -top-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary shadow-sm dark:bg-[hsl(224_35%_12%)]">
                <Circle className="h-2 w-2 fill-primary text-primary" aria-hidden />
                Focus
              </div>
              <p className="pt-2 text-base font-semibold leading-snug text-foreground sm:text-[17px]">{root.label}</p>
            </div>
          </div>
        ) : null}
      </div>

      <div className="relative px-4 pb-6 pt-2 sm:px-5">
        {columns.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No branches in this mind map.</p>
        ) : (
          <>
            <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Key themes &amp; threads
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {columns.map((branch, i) => (
                <BranchCard key={branch.id} node={branch} allNodes={parsed.nodes} accentIndex={i} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
