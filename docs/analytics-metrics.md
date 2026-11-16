# Analytics metrics definitions

Shared module: `apps/api/app/features/analytics_v2/metrics.py`.

## Principles

- Every number is deterministic (SQL/Python). No LLM-generated KPIs.
- Unknown = `null` in the API and `—` in the UI (tooltip: “Not enough data”). Never coerce to `0` for averages or rates.
- Show sample size (`n = …`) on averages and percentages. Suppress below `min_sample` (default **3**).
- Store timestamps in UTC; bucket calendar days by `organizations.timezone` (IANA).
- Hire date: `profiles.hire_date` (backfilled from enrollment / `created_at`).

## Core definitions

| Term | Definition |
|---|---|
| Joining date | `profiles.hire_date` |
| Active rep | ≥ 1 completed training session in the selected period |
| Practice hours | Sum of completed session `duration_seconds` / 3600, 1 decimal |
| Overall % | Mean process `overall_score` across scored sessions; null if none |
| Frequency | sessions / active weeks in range |
| Streak | Consecutive local-TZ days with ≥ 1 session |
| Improvement | mean(last 3 scored) − mean(first 3 scored) |
| Previous period | Equal-length window immediately before the selected range |
| Percentiles | Nearest-rank: `ceil(p/100 * N)` on ascending sorted values |

## Ramp milestones (days since joining)

- **M1** first completed session  
- **M2** first module certified  
- **M3** 5 modules completed  
- **M4** all 13 modules completed  
- **M5** Ready: overall % ≥ threshold (default 70) across last 3 scored sessions  

Median ramp time = median days to M5 among those who reached it; always report how many reps have not reached it (censored).

Ramp status = modules completed vs expected-pace curve → ahead / on track / behind (tolerance configurable).

## Voice Delivery

Computed on the **rep track only**. Pitch is **relative to the rep’s own baseline** only — never absolute pitch or accent scoring. Sessions with poor audio quality or under minimum duration are excluded and counted.
