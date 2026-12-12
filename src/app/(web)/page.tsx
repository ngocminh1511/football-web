import { Suspense } from "react";
import { MatchesPage } from "@/frontend/features/matches";

export default function HomePage() {
  return (
    <Suspense>
      <MatchesPage />
    </Suspense>
  );
}
