import { HttpError, handle, listMatches, refreshLive } from "@/backend/api";
import { vnDate } from "@/shared/time";
import type { StatusGroup } from "@/shared/constants";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const date = u.searchParams.get("date") ?? vnDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Ngày không hợp lệ.");
  const league = u.searchParams.get("league");
  const status = u.searchParams.get("status") as StatusGroup | null;
  // Trang "Đang đá": lấy tỷ số trực tiếp trước khi đọc database.
  if (u.searchParams.get("live") === "1") await refreshLive();
  return listMatches({
    date,
    leagueId: league ? Number(league) : undefined,
    status: status && ["upcoming", "live", "finished", "other"].includes(status) ? status : undefined,
    q: u.searchParams.get("q") ?? undefined,
  });
});
