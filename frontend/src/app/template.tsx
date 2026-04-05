'use client'

/**
 * Root app template — must not hide content behind a motion `initial` state.
 * A Framer enter animation here left the tree at opacity:0 when animate never ran
 * (hydration / App Router), causing a blank screen. Keep layout stable; animate inside pages if needed.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="min-h-0 w-full flex-1 flex flex-col">{children}</div>
}
