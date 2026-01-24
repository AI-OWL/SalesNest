import { Suspense } from "react";
import AIPracticePreparationClient from "./AIPracticePreparationClient";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <AIPracticePreparationClient />
    </Suspense>
  );
}
