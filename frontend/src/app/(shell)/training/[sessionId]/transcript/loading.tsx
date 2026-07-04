import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function TrainingSessionTranscriptLoading() {
  return <SalesNestGenericRouteSkeleton page="Transcript" detail="loading conversation transcript" maxWidthClassName="max-w-[960px]" />;
}
