import { redirect } from 'next/navigation';

export default function LibraryScenarioDetailRedirect({
  params,
}: {
  params: { scenarioId: string };
}) {
  redirect(`/training/scenarios/${encodeURIComponent(params.scenarioId)}`);
}
