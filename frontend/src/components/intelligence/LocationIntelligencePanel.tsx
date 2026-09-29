'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Plus,
  X,
  TrendingUp,
  Users,
  DollarSign,
  Zap,
  Loader2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api/authFetch';
import { LocationSearchInput, type LocationMatch } from './LocationSearchInput';

export interface SavedLocation {
  key: string;
  display_name: string;
  city: string;
  state: string;
  state_code: string;
  lat: number;
  lon: number;
  metro_area?: string;
  intelligence?: Record<string, unknown>;
  last_updated?: string;
}

type Intel = Record<string, unknown>;

export type MarketContextPayload = {
  label: string;
  metro: string;
  opportunitySummary: string;
  topRivalBrands: string;
  opportunityScore: string;
};

function savedLocationToMatch(loc: SavedLocation): LocationMatch {
  return {
    display_name: loc.display_name,
    city: loc.city,
    state: loc.state,
    state_code: loc.state_code,
    metro_area: loc.metro_area ?? '',
    lat: loc.lat,
    lon: loc.lon,
    is_ambiguous: false,
  };
}

function isPartialIntel(intel: Intel): boolean {
  const src = intel.data_sources;
  if (!Array.isArray(src)) return false;
  return src.some((s) => String(s).toLowerCase() === 'partial');
}

export function LocationIntelligencePanel({
  companyId,
  onMarketContextChange,
}: {
  companyId: string;
  onMarketContextChange?: (ctx: MarketContextPayload) => void;
}) {
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [activeLocation, setActiveLocation] = useState<SavedLocation | null>(null);
  const [isAddingLocation, setIsAddingLocation] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'market' | 'competition' | 'marketing' | 'training'
  >('overview');

  const loadSavedLocations = useCallback(async () => {
    try {
      const res = await authFetch<{ locations?: SavedLocation[] }>(
        `/api/intelligence/location/saved?company_id=${encodeURIComponent(companyId)}`
      );
      if (res.error || !res.data?.locations) {
        setSavedLocations([]);
        return;
      }
      setSavedLocations(res.data.locations);
      setActiveLocation((prev) => {
        if (prev) {
          const still = res.data!.locations!.find((l) => l.key === prev.key);
          return still ?? res.data!.locations![0] ?? null;
        }
        return res.data!.locations![0] ?? null;
      });
    } catch {
      setSavedLocations([]);
    }
  }, [companyId]);

  useEffect(() => {
    void loadSavedLocations();
  }, [loadSavedLocations]);

  useEffect(() => {
    if (!onMarketContextChange) return;
    if (!activeLocation) {
      onMarketContextChange({
        label: '',
        metro: '',
        opportunitySummary: '',
        topRivalBrands: '',
        opportunityScore: '',
      });
      return;
    }
    const locIntel = (activeLocation.intelligence ?? null) as Intel | null;
    const rivals = Array.isArray(locIntel?.top_competitors_local)
      ? (locIntel!.top_competitors_local as Record<string, unknown>[])
          .slice(0, 5)
          .map((c) => String(c.brand ?? ''))
          .filter(Boolean)
          .join(', ')
      : '';
    onMarketContextChange({
      label: `${activeLocation.city}, ${activeLocation.state_code}`,
      metro: String(locIntel?.metro_area ?? activeLocation.metro_area ?? ''),
      opportunitySummary: String(locIntel?.opportunity_summary ?? ''),
      topRivalBrands: rivals,
      opportunityScore: locIntel?.opportunity_score != null ? String(locIntel.opportunity_score) : '',
    });
  }, [activeLocation, onMarketContextChange]);

  const persistAndActivate = useCallback(
    async (match: LocationMatch, intelligence: Intel) => {
      const saveRes = await authFetch<{ locations?: SavedLocation[] }>('/api/intelligence/location/saved', {
        method: 'POST',
        body: JSON.stringify({
          company_id: companyId,
          display_name: match.display_name,
          city: match.city,
          state: match.state,
          state_code: match.state_code,
          metro_area: match.metro_area,
          lat: match.lat,
          lon: match.lon,
          intelligence,
        }),
      });
      if (saveRes.data?.locations) {
        setSavedLocations(saveRes.data.locations);
        const found = saveRes.data.locations.find(
          (l) =>
            l.city === match.city && l.state_code.toUpperCase() === match.state_code.toUpperCase()
        );
        if (found) setActiveLocation(found);
      } else {
        await loadSavedLocations();
      }
    },
    [companyId, loadSavedLocations]
  );

  const pollScanStatus = useCallback(
    async (taskId: string, match: LocationMatch) => {
      const stages = [
        'Resolving location data…',
        'Analyzing demographics…',
        'Scanning competitor landscape…',
        'Building marketing recommendations…',
        'Generating sales insights…',
        'Finalizing report…',
      ];
      let n = 0;
      for (;;) {
        const res = await authFetch<{
          status?: string;
          progress_pct?: number;
          stage?: string;
          result?: Intel;
          error?: string;
        }>(`/api/intelligence/location/status/${taskId}`);
        const data = res.data;
        if (data?.progress_pct != null) setScanProgress(data.progress_pct);
        if (data?.stage) setScanStage(data.stage);
        else {
          setScanStage(stages[n % stages.length]!);
          n += 1;
        }
        if (data?.status === 'complete' && data.result) {
          await persistAndActivate(match, data.result);
          setScanning(false);
          return;
        }
        if (data?.status === 'failed') {
          setScanStage(data.error || 'Analysis failed');
          setScanning(false);
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    },
    [persistAndActivate]
  );

  const handleLocationConfirmed = async (match: LocationMatch, opts?: { forceRefresh?: boolean }) => {
    setIsAddingLocation(false);
    setScanning(true);
    setScanProgress(0);
    setScanStage(opts?.forceRefresh ? 'Refreshing market scan…' : 'Starting location scan…');

    const res = await authFetch<{
      status?: string;
      task_id?: string | null;
      result?: Intel;
    }>('/api/intelligence/location/analyze', {
      method: 'POST',
      body: JSON.stringify({
        company_id: companyId,
        display_name: match.display_name,
        city: match.city,
        state: match.state,
        state_code: match.state_code,
        metro_area: match.metro_area,
        lat: match.lat,
        lon: match.lon,
        county: match.county ?? '',
        zip_codes: match.zip_codes ?? [],
        force_refresh: Boolean(opts?.forceRefresh),
      }),
    });

    if (res.error || !res.data) {
      setScanStage(res.error || 'Request failed');
      setScanning(false);
      return;
    }

    if (res.data.status === 'cached' && res.data.result) {
      await persistAndActivate(match, res.data.result);
      setScanning(false);
      return;
    }

    const taskId = res.data.task_id;
    if (!taskId) {
      setScanning(false);
      return;
    }
    await pollScanStatus(taskId, match);
  };

  const retryActiveLocationScan = async () => {
    if (!activeLocation) return;
    await handleLocationConfirmed(savedLocationToMatch(activeLocation), { forceRefresh: true });
  };

  const deleteLocation = async (locationKey: string) => {
    const res = await authFetch(
      `/api/intelligence/location/saved/${encodeURIComponent(locationKey)}?company_id=${encodeURIComponent(companyId)}`,
      { method: 'DELETE' }
    );
    if (res.error) return;
    await loadSavedLocations();
  };

  const intel = (activeLocation?.intelligence ?? null) as Intel | null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {savedLocations.map((loc) => (
          <div key={loc.key} className="flex items-center gap-1">
            <Button
              type="button"
              variant={activeLocation?.key === loc.key ? 'default' : 'outline'}
              size="sm"
              className="gap-2 rounded-xl"
              onClick={() => setActiveLocation(loc)}
            >
              <MapPin className="h-3.5 w-3.5" />
              {loc.city}, {loc.state_code}
            </Button>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:text-destructive"
              title="Remove location"
              onClick={() => void deleteLocation(loc.key)}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {savedLocations.length < 10 && !isAddingLocation && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2 rounded-xl border-dashed"
            onClick={() => setIsAddingLocation(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add location
          </Button>
        )}
      </div>

      {isAddingLocation && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">Search a location to analyze</p>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setIsAddingLocation(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <LocationSearchInput onLocationConfirmed={(m) => void handleLocationConfirmed(m)} />
          <p className="mt-2 text-xs text-muted-foreground">
            City names, ZIP codes, counties, or metro areas (US only).
          </p>
        </div>
      )}

      {scanning && (
        <div className="rounded-2xl border border-border bg-muted/30 p-6 text-center">
          <Loader2 className="mx-auto mb-4 h-7 w-7 animate-spin text-emerald-600" />
          <p className="font-medium text-foreground">{scanStage}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700"
              style={{ width: `${Math.min(100, scanProgress)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{scanProgress}%</p>
        </div>
      )}

      {!scanning && !activeLocation && savedLocations.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <MapPin className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="font-medium text-foreground">No locations analyzed yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add a location for market intelligence specific to that area.
          </p>
          <Button type="button" className="mt-5 rounded-xl" onClick={() => setIsAddingLocation(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add your first location
          </Button>
        </div>
      )}

      {intel && activeLocation && !scanning && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-foreground">
                  {String(intel.city ?? activeLocation.city)},{' '}
                  {String(intel.state ?? activeLocation.state)}
                </h3>
                {intel.opportunity_grade != null && (
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-sm font-bold ${
                      String(intel.opportunity_grade).startsWith('A')
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : String(intel.opportunity_grade).startsWith('B')
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-red-500/15 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {String(intel.opportunity_grade)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{String(intel.metro_area ?? '')}</p>
            </div>
            <div className="text-right">
              <div
                className={`text-3xl font-bold ${
                  Number(intel.opportunity_score) >= 80
                    ? 'text-emerald-500'
                    : Number(intel.opportunity_score) >= 60
                      ? 'text-amber-500'
                      : 'text-red-500'
                }`}
              >
                {intel.opportunity_score != null ? String(intel.opportunity_score) : '—'}
              </div>
              <div className="text-xs text-muted-foreground">opportunity score</div>
            </div>
          </div>

          {intel.opportunity_summary != null && (
            <div className="rounded-xl border border-border bg-muted/30 px-4 py-3">
              <p className="text-sm leading-relaxed text-foreground/90">{String(intel.opportunity_summary)}</p>
            </div>
          )}

          {isPartialIntel(intel) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <p className="text-sm text-foreground/90">
                  Last scan did not complete fully (timeout or API). Retry to run a fresh Hatch pass — estimates will
                  populate.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="shrink-0 gap-2"
                disabled={scanning}
                onClick={() => void retryActiveLocationScan()}
              >
                <RotateCcw className="h-4 w-4" />
                Retry scan
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-muted/20 p-1">
            {(
              [
                ['overview', 'Overview'],
                ['market', 'Market'],
                ['competition', 'Competition'],
                ['marketing', 'Marketing'],
                ['training', 'Training'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex-1 rounded-lg py-2 text-xs font-medium transition-colors ${
                  activeTab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && <OverviewTab intel={intel} />}
          {activeTab === 'market' && <MarketTab intel={intel} />}
          {activeTab === 'competition' && <CompetitionTab intel={intel} />}
          {activeTab === 'marketing' && <MarketingTab intel={intel} />}
          {activeTab === 'training' && <TrainingTab intel={intel} location={activeLocation} />}

          <p className="text-right text-xs text-muted-foreground">
            Last updated:{' '}
            {activeLocation.last_updated
              ? new Date(activeLocation.last_updated).toLocaleString()
              : String(intel.generated_at ?? '—')}
          </p>
        </>
      )}
    </div>
  );
}

function OverviewTab({ intel }: { intel: Intel }) {
  const stats = [
    { label: 'Population', value: intel.population != null ? Number(intel.population).toLocaleString() : '—', icon: Users },
    {
      label: 'Avg HH income',
      value:
        intel.avg_household_income != null ? `$${Math.round(Number(intel.avg_household_income) / 1000)}K` : '—',
      icon: DollarSign,
    },
    {
      label: 'EV adoption',
      value: intel.ev_adoption_rate_pct != null ? `${intel.ev_adoption_rate_pct}%` : '—',
      icon: Zap,
    },
    {
      label: 'KIA share',
      value: intel.kia_market_share_pct != null ? `${intel.kia_market_share_pct}%` : '—',
      icon: TrendingUp,
    },
  ];
  const employers = Array.isArray(intel.notable_employers) ? (intel.notable_employers as string[]) : [];
  const models = Array.isArray(intel.recommended_models) ? (intel.recommended_models as Record<string, unknown>[]) : [];
  const priorities = Array.isArray(intel.customer_priorities) ? (intel.customer_priorities as string[]) : [];
  const hotLocal = Array.isArray(intel.hot_selling_locally)
    ? (intel.hot_selling_locally as Record<string, unknown>[])
    : [];
  const budgetBands = Array.isArray(intel.budget_distribution)
    ? (intel.budget_distribution as Record<string, unknown>[])
    : [];
  const demandOverview = typeof intel.local_demand_overview === 'string' ? intel.local_demand_overview : '';
  const strategic = typeof intel.local_strategic_brief === 'string' ? intel.local_strategic_brief : '';
  const budgetRange = typeof intel.typical_buyer_budget_range_usd === 'string' ? intel.typical_buyer_budget_range_usd : '';
  const compNarrative = typeof intel.competitor_landscape_narrative === 'string' ? intel.competitor_landscape_narrative : '';

  return (
    <div className="space-y-4">
      {demandOverview.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Local demand &amp; buyer behavior</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{demandOverview}</p>
        </div>
      )}

      {strategic.length > 0 && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 dark:border-primary/25">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Strategic read — your market</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{strategic}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-border bg-card p-4 text-center shadow-sm dark:border-white/10"
          >
            <Icon className="mx-auto mb-2 h-4 w-4 text-muted-foreground" />
            <div className="text-lg font-semibold text-foreground">{value}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      {(budgetRange.length > 0 || budgetBands.length > 0) && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Typical purchase budgets (estimates)
          </p>
          {budgetRange.length > 0 && (
            <p className="mt-2 text-lg font-semibold text-foreground">{budgetRange}</p>
          )}
          {budgetBands.length > 0 && (
            <div className="mt-3 space-y-2">
              {budgetBands.map((b, i) => (
                <div
                  key={i}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2 last:border-0 dark:border-white/10"
                >
                  <span className="text-sm font-medium text-foreground">{String(b.range_label ?? '')}</span>
                  <span className="text-xs text-muted-foreground">
                    ~{String(b.estimated_share_pct ?? '—')}% · {String(b.typical_vehicle_examples ?? '')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {priorities.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            What shoppers prioritize here
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {priorities.map((p) => (
              <li key={p} className="flex items-start gap-2 text-sm text-foreground/90">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hotLocal.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Segments / nameplates with momentum
          </p>
          <div className="space-y-3">
            {hotLocal.map((h, i) => (
              <div key={i} className="rounded-lg border border-border bg-muted/20 px-3 py-2 dark:border-white/10">
                <p className="text-sm font-medium text-foreground">{String(h.segment_or_model ?? '')}</p>
                <p className="text-xs text-muted-foreground">{String(h.momentum ?? '')}</p>
                <p className="mt-1 text-xs text-foreground/80">{String(h.kia_relevance ?? '')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {compNarrative.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Competitive snapshot</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{compNarrative}</p>
        </div>
      )}

      {employers.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Notable employers & institutions
          </p>
          <div className="flex flex-wrap gap-2">
            {employers.map((emp) => (
              <span key={emp} className="rounded-full bg-muted px-3 py-1.5 text-xs text-foreground/80">
                {emp}
              </span>
            ))}
          </div>
        </div>
      )}

      {models.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            KIA models to emphasize
          </p>
          <div className="space-y-3">
            {models.map((rec, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{String(rec.model ?? '')}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{String(rec.reason ?? '')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MarketTab({ intel }: { intel: Intel }) {
  const segments = Array.isArray(intel.top_vehicle_segments)
    ? (intel.top_vehicle_segments as { segment?: string; share_pct?: number }[])
    : [];
  const peaks = Array.isArray(intel.seasonal_peaks)
    ? (intel.seasonal_peaks as { period?: string; why?: string; models_to_push?: string[] }[])
    : [];
  const trx =
    intel.avg_vehicle_transaction_price != null
      ? Number(intel.avg_vehicle_transaction_price).toLocaleString()
      : null;
  const regs =
    intel.new_vehicle_registrations_annual != null
      ? Number(intel.new_vehicle_registrations_annual).toLocaleString()
      : null;
  const demandBlurb = typeof intel.local_demand_overview === 'string' ? intel.local_demand_overview : '';

  return (
    <div className="space-y-4">
      {demandBlurb.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Market demand (Hatch)</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{demandBlurb}</p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {trx != null && (
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
            <p className="text-xs text-muted-foreground">Est. avg new vehicle transaction</p>
            <p className="mt-1 text-xl font-bold text-foreground">${trx}</p>
            <p className="mt-1 text-xs text-muted-foreground">Metro style estimate; use with your CRM for precision.</p>
          </div>
        )}
        {regs != null && (
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
            <p className="text-xs text-muted-foreground">Est. annual new registrations (market)</p>
            <p className="mt-1 text-xl font-bold text-foreground">{regs}</p>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Vehicle segments</p>
        <div className="space-y-2.5">
          {segments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No segment mix in this scan — retry or check Hatch response.</p>
          ) : (
            segments.map((seg) => (
              <div key={String(seg.segment)}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-foreground/80">{seg.segment}</span>
                  <span className="text-muted-foreground">{seg.share_pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{ width: `${Math.min(100, Number(seg.share_pct) || 0)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 shadow-sm">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">EV notes</p>
        <p className="text-sm leading-relaxed text-foreground/80">{String(intel.ev_infrastructure_notes ?? '—')}</p>
        {intel.federal_ev_incentive_eligible_pct != null && (
          <p className="mt-2 text-xs text-muted-foreground">
            ~{String(intel.federal_ev_incentive_eligible_pct)}% of buyers may align with federal EV credit scenarios
            (estimates).
          </p>
        )}
      </div>

      {peaks.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Seasonal peaks</p>
          <div className="space-y-3">
            {peaks.map((peak, i) => (
              <div key={i} className="border-l-2 border-amber-500/40 pl-3">
                <p className="text-sm font-medium text-foreground">{peak.period}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{peak.why}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(peak.models_to_push ?? []).map((m) => (
                    <span key={m} className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-300">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CompetitionTab({ intel }: { intel: Intel }) {
  const comps = Array.isArray(intel.top_competitors_local)
    ? (intel.top_competitors_local as Record<string, unknown>[])
    : [];
  const conq = Array.isArray(intel.conquest_targets) ? (intel.conquest_targets as Record<string, unknown>[]) : [];
  const dealers = Array.isArray(intel.kia_dealers_in_area) ? (intel.kia_dealers_in_area as Record<string, unknown>[]) : [];
  const narrative = typeof intel.competitor_landscape_narrative === 'string' ? intel.competitor_landscape_narrative : '';

  return (
    <div className="space-y-4">
      {narrative.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Competitive landscape (Hatch)</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{narrative}</p>
        </div>
      )}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Local competitors</p>
        <div className="space-y-2">
          {comps.map((comp, idx) => (
            <div
              key={`${String(comp.brand)}-${idx}`}
              className="flex items-center justify-between border-b border-border py-2.5 last:border-0"
            >
              <div>
                <p className="text-sm font-medium text-foreground">{String(comp.brand)}</p>
                <p className="text-xs text-muted-foreground">
                  {String(comp.dealers_count ?? comp.dealers ?? '—')} dealers · {String(comp.why ?? '')}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-1 text-xs font-medium ${
                  comp.threat_level === 'high'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                    : comp.threat_level === 'medium'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {String(comp.threat_level ?? '—')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {conq.length > 0 && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            Conquest opportunities
          </p>
          <div className="space-y-3">
            {conq.map((t, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-3">
                <p className="text-sm font-medium text-foreground">
                  {String(t.from_brand)} {String(t.target_model ?? t.model ?? '')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{String(t.reason ?? '')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {dealers.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Nearby KIA points</p>
          <div className="space-y-2">
            {dealers.map((d, i) => (
              <div key={i} className="flex items-center justify-between border-b border-border py-2 last:border-0">
                <div>
                  <p className="text-sm text-foreground">{String(d.name)}</p>
                  {d.address != null && <p className="text-xs text-muted-foreground">{String(d.address)}</p>}
                </div>
                <div className="shrink-0 text-right text-xs">
                  <p className="text-muted-foreground">{String(d.distance_miles)} mi</p>
                  <span className="text-muted-foreground">{String(d.estimated_volume)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MarketingTab({ intel }: { intel: Intel }) {
  const channels = Array.isArray(intel.top_channels) ? (intel.top_channels as Record<string, unknown>[]) : [];
  const zips = Array.isArray(intel.target_zip_codes) ? (intel.target_zip_codes as string[]) : [];
  const events = Array.isArray(intel.local_events_opportunities) ? (intel.local_events_opportunities as string[]) : [];
  const angles = typeof intel.local_strategic_brief === 'string' ? intel.local_strategic_brief : '';

  return (
    <div className="space-y-4">
      {angles.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm dark:border-white/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Positioning &amp; messaging angles
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{angles}</p>
        </div>
      )}
      <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 shadow-sm">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Recommended monthly budget</p>
        <p className="text-2xl font-bold text-foreground">{String(intel.marketing_budget_range ?? '—')}</p>
        <p className="mt-1 text-xs text-muted-foreground">Indicative range for a single point dealer (estimates).</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Channels</p>
        <div className="space-y-3">
          {channels.map((ch, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">{String(ch.channel)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{String(ch.reason ?? '')}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {zips.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Priority ZIPs</p>
          <div className="flex flex-wrap gap-2">
            {zips.map((zip) => (
              <span key={zip} className="rounded-lg bg-muted px-3 py-1.5 font-mono text-sm text-foreground/80">
                {zip}
              </span>
            ))}
          </div>
        </div>
      )}

      {events.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Local events</p>
          <ul className="space-y-1.5">
            {events.map((ev) => (
              <li key={ev} className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                {ev}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function TrainingTab({ intel, location }: { intel: Intel; location: SavedLocation }) {
  const priorities = Array.isArray(intel.local_training_priorities) ? (intel.local_training_priorities as string[]) : [];
  const objections = Array.isArray(intel.top_objections) ? (intel.top_objections as Record<string, unknown>[]) : [];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Training priorities — {location.city}
        </p>
        <ol className="space-y-3">
          {priorities.map((p, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed text-foreground/90">{p}</p>
            </li>
          ))}
        </ol>
      </div>

      {objections.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Objections & counters</p>
          <div className="space-y-3">
            {objections.map((obj, i) => (
              <div key={i} className="rounded-xl border border-border bg-muted/30 p-3">
                <p className="text-sm font-medium text-foreground">&ldquo;{String(obj.objection)}&rdquo;</p>
                <p className="mt-1 text-xs italic text-muted-foreground">{String(obj.why_local ?? '')}</p>
                <div className="mt-2 border-t border-border pt-2">
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Counter</p>
                  <p className="text-xs leading-relaxed text-foreground/80">{String(obj.counter ?? '')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-400">
          Cultural notes
        </p>
        <p className="text-sm leading-relaxed text-foreground/80">{String(intel.cultural_notes ?? '—')}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Price sensitivity:</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
            {String(intel.price_sensitivity ?? '—')}
          </span>
        </div>
      </div>
    </div>
  );
}
