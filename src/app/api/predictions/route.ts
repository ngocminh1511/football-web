import { HttpError, getPredictions, handle } from "@/backend/api";
import { vnDate } from "@/shared/time";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const date = new URL(req.url).searchParams.get("date") ?? vnDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Ngày không hợp lệ.");
  return getPredictions(date);
});
