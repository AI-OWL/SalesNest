/**
 * Common US time zones (IANA). Stored values are tz database IDs.
 * UI labels use stable shortcuts + region names (e.g. EST / EDT · Eastern Time).
 */
export const US_PROFILE_TIMEZONE_OPTIONS = [
  {
    iana: 'America/New_York',
    city: 'New York',
    shortcuts: 'EST / EDT',
    title: 'Eastern Time',
  },
  {
    iana: 'America/Chicago',
    city: 'Chicago',
    shortcuts: 'CST / CDT',
    title: 'Central Time',
  },
  {
    iana: 'America/Denver',
    city: 'Denver',
    shortcuts: 'MST / MDT',
    title: 'Mountain Time',
  },
  {
    iana: 'America/Phoenix',
    city: 'Phoenix',
    shortcuts: 'MST',
    title: 'Mountain Standard (no DST)',
  },
  {
    iana: 'America/Los_Angeles',
    city: 'Los Angeles',
    shortcuts: 'PST / PDT',
    title: 'Pacific Time',
  },
  {
    iana: 'America/Anchorage',
    city: 'Anchorage',
    shortcuts: 'AKST / AKDT',
    title: 'Alaska Time',
  },
  {
    iana: 'Pacific/Honolulu',
    city: 'Honolulu',
    shortcuts: 'HST',
    title: 'Hawaii-Aleutian',
  },
] as const;

export type UsProfileTimezone = (typeof US_PROFILE_TIMEZONE_OPTIONS)[number]['iana'];

const IDS = new Set<string>(US_PROFILE_TIMEZONE_OPTIONS.map((z) => z.iana));

export function normalizeUsMainlandTimezone(
  stored: string | undefined,
  browserTimezone: string
): UsProfileTimezone {
  const s = stored?.trim();
  if (s && IDS.has(s)) return s as UsProfileTimezone;
  const b = browserTimezone.trim();
  if (IDS.has(b)) return b as UsProfileTimezone;
  return 'America/New_York';
}

/** Shown in the Select (list + trigger) and used for typeahead. */
export function timezoneSelectTextValue(z: (typeof US_PROFILE_TIMEZONE_OPTIONS)[number]): string {
  return `${z.shortcuts} · ${z.title}`;
}
