import { Suspense } from "react";
import { PredictionsPage } from "@/frontend/features/predictions";

export default function Page() {
  return (
    <Suspense>
      <PredictionsPage />
    </Suspense>
  );
}
