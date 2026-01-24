import { Suspense } from "react";
import TrainingPreparationClient from "./TrainingPreparationClient";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600" />
        </div>
      }
    >
      <TrainingPreparationClient />
    </Suspense>
  );
}
