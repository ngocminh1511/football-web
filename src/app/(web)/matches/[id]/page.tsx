import { MatchDetailView } from "@/frontend/features/match-detail";

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MatchDetailView id={Number(id)} />;
}
