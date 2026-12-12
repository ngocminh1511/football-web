import { getMatchDetail, handle, parseId } from "@/backend/api";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  return getMatchDetail(id, { refresh: new URL(req.url).searchParams.get("refresh") === "1" });
});
