'use client';

import { libraryGetTracks } from '@/lib/library/libraryMockStore';
import { ModuleCreatePageClient } from '@/components/library/ModuleCreatePageClient';

export default function LibraryCreatePage() {
  return <ModuleCreatePageClient initialTracks={libraryGetTracks()} />;
}
