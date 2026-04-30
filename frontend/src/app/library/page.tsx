import { getLibraryPageData } from '@/lib/library/getLibraryPageData'
import { LibraryBody } from '@/components/library/LibraryBody'

export const dynamic = 'force-dynamic'

export default async function LibraryPage() {
  const { modules, tracks } = await getLibraryPageData()
  return <LibraryBody initialModules={modules} initialTracks={tracks} />
}
