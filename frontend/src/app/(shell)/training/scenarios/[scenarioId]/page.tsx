import { redirect } from 'next/navigation';

export default function TrainingScenarioDetailRedirect({
  params,
}: {
  params: { scenarioId: string };
}) {
  redirect(`/training?scenario=${encodeURIComponent(params.scenarioId)}#training-hub-practice`);
}
