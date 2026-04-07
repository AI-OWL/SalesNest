'use client';

export type CompanyIntelligenceReportData = Record<string, unknown>;

export function CompanyIntelligenceReportView({
  report,
  scrollClassName = 'max-h-[min(28rem,55vh)]',
}: {
  report: CompanyIntelligenceReportData;
  /** Tailwind max-height + overflow classes for the scroll region */
  scrollClassName?: string;
}) {
  const overview = String(report.company_overview || '').trim();
  const vp = String(report.value_proposition || '').trim();
  const icp = String(report.icp || '').trim();
  const tone = String(report.tone_and_voice || '').trim();
  const headlines = Array.isArray(report.headline_insights) ? report.headline_insights.map(String) : [];
  const diffs = Array.isArray(report.key_differentiators) ? report.key_differentiators.map(String) : [];
  const trends = Array.isArray(report.industry_trends) ? report.industry_trends.map(String) : [];
  const modules = Array.isArray(report.suggested_module_topics) ? report.suggested_module_topics.map(String) : [];
  const scenarios = Array.isArray(report.suggested_scenario_types) ? report.suggested_scenario_types.map(String) : [];
  const genAt = report.generated_at ? String(report.generated_at) : null;

  if (!overview && !headlines.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Report is still empty — run research again after saving DNA.
      </p>
    );
  }

  return (
    <div className={`space-y-4 overflow-y-auto pr-1 text-sm ${scrollClassName}`}>
      {genAt ? (
        <p className="text-xs text-muted-foreground">Generated {new Date(genAt).toLocaleString()}</p>
      ) : null}
      {headlines.length > 0 && (
        <ul className="list-disc space-y-1 pl-4 font-medium text-foreground">
          {headlines.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      {overview ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Overview</p>
          <p className="mt-1 whitespace-pre-wrap text-foreground/90">{overview}</p>
        </div>
      ) : null}
      {vp ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Value proposition</p>
          <p className="mt-1 whitespace-pre-wrap text-foreground/90">{vp}</p>
        </div>
      ) : null}
      {icp ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">ICP</p>
          <p className="mt-1 whitespace-pre-wrap text-foreground/90">{icp}</p>
        </div>
      ) : null}
      {tone ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tone &amp; voice</p>
          <p className="mt-1 whitespace-pre-wrap text-foreground/90">{tone}</p>
        </div>
      ) : null}
      {diffs.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Differentiators</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground/90">
            {diffs.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      {trends.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Industry trends</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground/90">
            {trends.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {(modules.length > 0 || scenarios.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {modules.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Suggested modules</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground/90">
                {modules.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {scenarios.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Scenario ideas</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground/90">
                {scenarios.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
