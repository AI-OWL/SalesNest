'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Filter, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type LogLevel = 'info' | 'warning' | 'error';

export interface ProgramActivityLog {
  id: string;
  timestamp: string;
  level: LogLevel;
  service: string;
  message: string;
  duration: string;
  status: string;
  tags: string[];
}

type Filters = {
  level: string[];
  service: string[];
  status: string[];
};

/** Curated sample stream — reads as “program telemetry”, not generic infra. */
const SAMPLE_LOGS: ProgramActivityLog[] = [
  {
    id: '1',
    timestamp: '2024-11-08T14:32:45Z',
    level: 'info',
    service: 'sessions',
    message: 'Voice simulation scored · objection drill completed',
    duration: '245ms',
    status: '200',
    tags: ['sim', 'score'],
  },
  {
    id: '2',
    timestamp: '2024-11-08T14:32:42Z',
    level: 'warning',
    service: 'enrollment',
    message: 'Cohort pacing behind target for week 3 ramp',
    duration: '1.2s',
    status: 'warning',
    tags: ['cohort', 'pacing'],
  },
  {
    id: '3',
    timestamp: '2024-11-08T14:32:40Z',
    level: 'error',
    service: 'integrations',
    message: 'CRM webhook delivery failed · retry scheduled',
    duration: '5.1s',
    status: '503',
    tags: ['crm', 'webhook'],
  },
  {
    id: '4',
    timestamp: '2024-11-08T14:32:38Z',
    level: 'info',
    service: 'library',
    message: 'Module published from Company DNA blueprint',
    duration: '156ms',
    status: '201',
    tags: ['module', 'dna'],
  },
  {
    id: '5',
    timestamp: '2024-11-08T14:32:35Z',
    level: 'info',
    service: 'notifications',
    message: 'Manager digest queued for 6 owners',
    duration: '432ms',
    status: '200',
    tags: ['email', 'digest'],
  },
  {
    id: '6',
    timestamp: '2024-11-08T14:32:32Z',
    level: 'error',
    service: 'billing',
    message: 'Seat sync deferred · upstream rate limit',
    duration: '2.3s',
    status: '502',
    tags: ['seats', 'stripe'],
  },
  {
    id: '7',
    timestamp: '2024-11-08T14:32:30Z',
    level: 'info',
    service: 'coaching',
    message: 'Skill radar recomputed after latest sim batch',
    duration: '876ms',
    status: '200',
    tags: ['radar', 'batch'],
  },
  {
    id: '8',
    timestamp: '2024-11-08T14:32:28Z',
    level: 'warning',
    service: 'sessions',
    message: 'Rep idle > 7d · nudge template selected',
    duration: '145ms',
    status: '429',
    tags: ['idle', 'nudge'],
  },
];

const levelStyles: Record<LogLevel, string> = {
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  error: 'bg-red-500/10 text-red-600 dark:text-red-400',
};

const statusStyles: Record<string, string> = {
  '200': 'text-emerald-600 dark:text-emerald-400',
  '201': 'text-emerald-600 dark:text-emerald-400',
  '429': 'text-amber-600 dark:text-amber-400',
  '502': 'text-red-600 dark:text-red-400',
  '503': 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
};

function LogRow({
  log,
  expanded,
  onToggle,
  embedded,
}: {
  log: ProgramActivityLog;
  expanded: boolean;
  onToggle: () => void;
  embedded: boolean;
}) {
  const formattedTime = new Date(log.timestamp).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <>
      <motion.button
        type="button"
        onClick={onToggle}
        className={cn(
          'w-full p-4 text-left transition-colors',
          embedded
            ? 'hover:bg-[color:var(--s3)] active:bg-[color:var(--s4)]'
            : 'hover:bg-muted/50 active:bg-muted/70',
        )}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap sm:gap-4">
          <motion.div
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="flex shrink-0"
          >
            <ChevronDown
              className={cn('h-4 w-4', embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground')}
              aria-hidden
            />
          </motion.div>

          <Badge variant="secondary" className={cn('shrink-0 capitalize', levelStyles[log.level])}>
            {log.level}
          </Badge>

          <time
            className={cn(
              'w-20 shrink-0 font-mono text-xs tabular-nums',
              embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
            )}
          >
            {formattedTime}
          </time>

          <span
            className={cn(
              'min-w-max shrink-0 text-sm font-medium',
              embedded ? 'text-[color:var(--t1)]' : 'text-foreground',
            )}
          >
            {log.service}
          </span>

          <p
            className={cn(
              'min-w-0 flex-1 truncate text-sm',
              embedded ? 'text-[color:var(--t2)]' : 'text-muted-foreground',
            )}
          >
            {log.message}
          </p>

          <span
            className={cn(
              'shrink-0 font-mono text-sm font-semibold tabular-nums',
              statusStyles[log.status] ?? (embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground'),
            )}
          >
            {log.status}
          </span>

          <span
            className={cn(
              'w-16 shrink-0 text-right font-mono text-xs tabular-nums',
              embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
            )}
          >
            {log.duration}
          </span>
        </div>
      </motion.button>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={cn(
              'overflow-hidden border-t',
              embedded ? 'border-[color:var(--line)] bg-[color:var(--s3)]' : 'border-border bg-muted/50',
            )}
          >
            <div className="space-y-4 p-4">
              <div>
                <p
                  className={cn(
                    'mb-2 text-xs font-semibold uppercase tracking-wide',
                    embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                  )}
                >
                  Message
                </p>
                <p
                  className={cn(
                    'rounded p-3 font-mono text-sm',
                    embedded
                      ? 'bg-[color:var(--s2)] text-[color:var(--t1)] ring-1 ring-[color:var(--line2)]'
                      : 'bg-background text-foreground',
                  )}
                >
                  {log.message}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p
                    className={cn(
                      'mb-1 text-xs font-semibold uppercase tracking-wide',
                      embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                    )}
                  >
                    Duration
                  </p>
                  <p className={cn('font-mono', embedded ? 'text-[color:var(--t1)]' : 'text-foreground')}>
                    {log.duration}
                  </p>
                </div>
                <div>
                  <p
                    className={cn(
                      'mb-1 text-xs font-semibold uppercase tracking-wide',
                      embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                    )}
                  >
                    Timestamp
                  </p>
                  <p className={cn('font-mono text-xs', embedded ? 'text-[color:var(--t1)]' : 'text-foreground')}>
                    {log.timestamp}
                  </p>
                </div>
              </div>

              <div>
                <p
                  className={cn(
                    'mb-2 text-xs font-semibold uppercase tracking-wide',
                    embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                  )}
                >
                  Tags
                </p>
                <div className="flex flex-wrap gap-2">
                  {log.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

function FilterPanel({
  filters,
  onChange,
  logs,
  embedded,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
  logs: ProgramActivityLog[];
  embedded: boolean;
}) {
  const levels = Array.from(new Set(logs.map((log) => log.level)));
  const services = Array.from(new Set(logs.map((log) => log.service)));
  const statuses = Array.from(new Set(logs.map((log) => log.status)));

  const toggleFilter = (category: keyof Filters, value: string) => {
    const current = filters[category];
    const updated = current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value];
    onChange({ ...filters, [category]: updated });
  };

  const clearAll = () => {
    onChange({ level: [], service: [], status: [] });
  };

  const hasActiveFilters = Object.values(filters).some((group) => group.length > 0);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ delay: 0.05 }}
      className={cn(
        'flex h-full flex-col space-y-6 overflow-y-auto p-4',
        embedded ? 'bg-[color:var(--s3)]' : 'bg-card',
      )}
    >
      <div className="flex items-center justify-between">
        <h3 className={cn('text-sm font-semibold', embedded ? 'text-[color:var(--t1)]' : 'text-foreground')}>
          Filters
        </h3>
        {hasActiveFilters ? (
          <Button variant="ghost" size="sm" onClick={clearAll} className="h-6 text-xs">
            Clear
          </Button>
        ) : null}
      </div>

      <div className="space-y-3">
        <p
          className={cn(
            'text-xs font-semibold uppercase tracking-wide',
            embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
          )}
        >
          Level
        </p>
        <div className="space-y-2">
          {levels.map((level) => {
            const selected = filters.level.includes(level);
            return (
              <motion.button
                key={level}
                type="button"
                whileHover={{ x: 2 }}
                onClick={() => toggleFilter('level', level)}
                aria-pressed={selected}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                  selected
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)]/30 text-[color:var(--blue)]'
                    : embedded
                      ? 'border-[color:var(--line2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)]/50'
                      : 'border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40',
                )}
              >
                <span className="capitalize">{level}</span>
                {selected ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <p
          className={cn(
            'text-xs font-semibold uppercase tracking-wide',
            embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
          )}
        >
          Service
        </p>
        <div className="space-y-2">
          {services.map((service) => {
            const selected = filters.service.includes(service);
            return (
              <motion.button
                key={service}
                type="button"
                whileHover={{ x: 2 }}
                onClick={() => toggleFilter('service', service)}
                aria-pressed={selected}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                  selected
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)]/30 text-[color:var(--blue)]'
                    : embedded
                      ? 'border-[color:var(--line2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)]/50'
                      : 'border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40',
                )}
              >
                <span>{service}</span>
                {selected ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <p
          className={cn(
            'text-xs font-semibold uppercase tracking-wide',
            embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
          )}
        >
          Status
        </p>
        <div className="space-y-2">
          {statuses.map((status) => {
            const selected = filters.status.includes(status);
            return (
              <motion.button
                key={status}
                type="button"
                whileHover={{ x: 2 }}
                onClick={() => toggleFilter('status', status)}
                aria-pressed={selected}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                  selected
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)]/30 text-[color:var(--blue)]'
                    : embedded
                      ? 'border-[color:var(--line2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)]/50'
                      : 'border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40',
                )}
              >
                <span>{status}</span>
                {selected ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              </motion.button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

export type InteractiveLogsTableProps = {
  /**
   * `embedded` — sits inside workspace / command center (no full-viewport shell).
   * `page` — standalone demo / full-page layout.
   */
  variant?: 'page' | 'embedded';
  className?: string;
  /** Override sample rows (e.g. wire to API later). */
  logs?: ProgramActivityLog[];
};

export function InteractiveLogsTable({
  variant = 'page',
  className,
  logs: logsProp,
}: InteractiveLogsTableProps) {
  const sourceLogs = logsProp ?? SAMPLE_LOGS;
  const embedded = variant === 'embedded';

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    level: [],
    service: [],
    status: [],
  });

  const filteredLogs = useMemo(() => {
    return sourceLogs.filter((log) => {
      const lowerQuery = searchQuery.toLowerCase();
      const matchSearch =
        log.message.toLowerCase().includes(lowerQuery) || log.service.toLowerCase().includes(lowerQuery);
      const matchLevel = filters.level.length === 0 || filters.level.includes(log.level);
      const matchService = filters.service.length === 0 || filters.service.includes(log.service);
      const matchStatus = filters.status.length === 0 || filters.status.includes(log.status);
      return matchSearch && matchLevel && matchService && matchStatus;
    });
  }, [filters, searchQuery, sourceLogs]);

  const activeFilters = filters.level.length + filters.service.length + filters.status.length;

  const headerShell = embedded
    ? 'border-b border-[color:var(--line)] bg-[color:var(--s2)] px-5 py-4 sm:px-6 sm:py-5'
    : 'border-b border-border bg-card p-6';

  const body = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className={headerShell}>
        <div className="space-y-4">
          <div>
            {embedded ? (
              <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                Program activity
              </p>
            ) : null}
            <h1
              className={cn(
                'font-semibold tracking-tight text-foreground',
                embedded ? 'mt-1 text-[15px] text-[color:var(--t1)]' : 'text-2xl',
              )}
            >
              {embedded ? 'Live log' : 'Logs'}
            </h1>
            <p className={cn('text-sm', embedded ? 'mt-1 text-[11px] text-[color:var(--t3)]' : 'text-muted-foreground')}>
              {embedded
                ? `${filteredLogs.length} of ${sourceLogs.length} events · search, filter, expand rows`
                : `${filteredLogs.length} of ${sourceLogs.length} logs`}
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className={cn(
                  'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2',
                  embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                )}
                aria-hidden
              />
              <Input
                placeholder={embedded ? 'Search by message or service…' : 'Search logs by message or service...'}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className={cn(
                  'h-9 pl-9 text-sm',
                  embedded &&
                    'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
                )}
              />
            </div>
            <Button
              variant={showFilters ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowFilters((current) => !current)}
              className="relative shrink-0"
            >
              <Filter className="h-4 w-4" aria-hidden />
              {activeFilters > 0 ? (
                <Badge
                  variant="destructive"
                  className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center p-0 text-[10px]"
                >
                  {activeFilters}
                </Badge>
              ) : null}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>
          {showFilters ? (
            <motion.div
              key="filters"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 280, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={cn('overflow-hidden', embedded ? 'border-r border-[color:var(--line)]' : 'border-r border-border')}
            >
              <FilterPanel filters={filters} onChange={setFilters} logs={sourceLogs} embedded={embedded} />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className={cn('divide-y', embedded ? 'divide-[color:var(--line)]' : 'divide-border')}>
            <AnimatePresence mode="popLayout">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log, index) => (
                  <motion.div
                    key={log.id}
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2, delay: index * 0.02 }}
                  >
                    <LogRow
                      log={log}
                      expanded={expandedId === log.id}
                      embedded={embedded}
                      onToggle={() => setExpandedId((current) => (current === log.id ? null : log.id))}
                    />
                  </motion.div>
                ))
              ) : (
                <motion.div
                  key="empty-state"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="p-12 text-center"
                >
                  <p className={embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground'}>
                    No logs match your filters.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div
        role="region"
        aria-label="Program activity log"
        className={cn('flex min-h-0 w-full min-w-0 flex-col overflow-hidden antialiased', className)}
      >
        {body}
      </div>
    );
  }

  return (
    <main className={cn('flex h-full min-h-0 w-full flex-col bg-background', className)}>
      {body}
    </main>
  );
}
