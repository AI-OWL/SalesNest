type SearchParamsLike = URLSearchParams | { get: (key: string) => string | null };

const MODULE_ID_PATH_PATTERNS: RegExp[] = [
  /\/hatch\/learn\/modules\/([^/?#]+)/,
  /\/library\/courses\/[^/]+\/modules\/([^/?#]+)/,
  /\/hatch\/admin\/course\/modules\/([^/?#]+)/,
  /\/hatch\/admin\/preview\/([^/?#]+)/,
];

/**
 * Resolve a Hatch module UUID from explicit props, URL path, or query string.
 * Used by module voice assessment + mentor debrief when not rendered under /hatch/learn/modules/:id.
 */
export function resolveHatchModuleId(opts: {
  moduleIdProp?: string | null;
  pathname?: string;
  searchParams?: SearchParamsLike | null;
}): string {
  const fromProp = opts.moduleIdProp?.trim();
  if (fromProp) return fromProp;

  const pathname = opts.pathname?.trim() ?? '';
  for (const pattern of MODULE_ID_PATH_PATTERNS) {
    const match = pathname.match(pattern);
    const id = match?.[1]?.trim();
    if (id) return decodeURIComponent(id);
  }

  const searchParams = opts.searchParams;
  if (searchParams) {
    for (const key of ['moduleId', 'module_id']) {
      const value = searchParams.get(key)?.trim();
      if (value) return value;
    }
  }

  return '';
}
