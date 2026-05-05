import type { ReactNode } from 'react'
import { LibraryLayoutClient } from '@/components/library/LibraryLayoutClient'

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return <LibraryLayoutClient>{children}</LibraryLayoutClient>
}
