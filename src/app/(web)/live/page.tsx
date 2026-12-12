import { Suspense } from "react";
import { MatchesPage } from "@/frontend/features/matches";

export default function LivePage() {
  return (
    <Suspense>
      <MatchesPage mode="live" />
    </Suspense>
  );
}
