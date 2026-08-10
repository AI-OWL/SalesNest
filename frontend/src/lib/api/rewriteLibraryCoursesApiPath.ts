/**
 * Map Next-era `/api/library/courses*` aliases to Hatch paths.
 * Production ALB routes `/api/*` to the Python API (not Next), so same-origin
 * library proxies 404 unless rewritten to `/api/hatch/courses/*`.
 */
export function rewriteLibraryCoursesApiPath(path: string, method = 'GET'): string {
  const qIdx = path.indexOf('?')
  const pathname = qIdx >= 0 ? path.slice(0, qIdx) : path
  const query = qIdx >= 0 ? path.slice(qIdx) : ''
  if (pathname === '/api/library/courses' || pathname === '/api/library/courses/') {
    const hatch =
      method.toUpperCase() === 'POST' ? '/api/hatch/courses/create' : '/api/hatch/courses/list'
    return `${hatch}${query}`
  }
  if (pathname.startsWith('/api/library/courses/')) {
    return `/api/hatch/courses/${pathname.slice('/api/library/courses/'.length)}${query}`
  }
  return path
}
