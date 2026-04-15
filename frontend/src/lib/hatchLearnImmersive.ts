/** Hatch Learn routes where the shell should be full-bleed (no Hatch learn rail, no primary app sidebar). */
export function hatchLearnIsImmersivePathname(pathname: string): boolean {
  return (
    pathname.includes('/hatch/learn/modules/') ||
    pathname.startsWith('/hatch/learn/capstone') ||
    pathname.startsWith('/hatch/learn/complete') ||
    pathname.startsWith('/hatch/learn/course-rooms-demo')
  );
}
