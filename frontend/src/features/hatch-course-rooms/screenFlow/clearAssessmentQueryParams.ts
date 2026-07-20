/**
 * Strip assessment URL fallback params while preserving course/enrollment query.
 * Returns null when nothing to clear.
 */
export function hrefWithoutAssessmentQuery(
  pathname: string,
  searchParams: { toString(): string },
): string | null {
  const next = new URLSearchParams(searchParams.toString());
  if (!next.has("assessment_done") && !next.has("session_id")) return null;
  next.delete("assessment_done");
  next.delete("session_id");
  const base = pathname.split("?")[0] || pathname;
  const q = next.toString();
  return q ? `${base}?${q}` : base;
}

/** Clear assessment_done / session_id from the current browser URL (client only). */
export function clearAssessmentQueryParams(router: {
  replace: (href: string) => void;
}): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("assessment_done") && !url.searchParams.has("session_id")) {
    return;
  }
  url.searchParams.delete("assessment_done");
  url.searchParams.delete("session_id");
  router.replace(`${url.pathname}${url.search}${url.hash}`);
}
