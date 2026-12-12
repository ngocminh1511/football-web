import { getPerformance, handle } from "@/backend/api";
import { MARKETS, type Market } from "@/shared/constants";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const p = new URL(req.url).searchParams;
  const market = p.get("market");
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(p.get(k) ?? "") ? p.get(k)! : undefined);
  return getPerformance({
    market: market && MARKETS.includes(market as Market) ? (market as Market) : undefined,
    leagueId: p.get("league") ? Number(p.get("league")) : undefined,
    promptId: p.get("prompt") ?? undefined,
    from: date("from"),
    to: date("to"),
  });
});
