import { Suspense } from "react";
import TrainingPreparationClient from "./TrainingPreparationClient";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-2 border-muted-foreground/30 border-t-emerald-500" />
        </div>
      }
    >
      <TrainingPreparationClient />
    </Suspense>
  );
}
