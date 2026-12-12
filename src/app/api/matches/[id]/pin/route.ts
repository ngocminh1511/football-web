import { z } from "zod";
import { handle, parseBody, parseId, pinMatch } from "@/backend/api";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  const { pinned } = await parseBody(req, z.object({ pinned: z.boolean() }));
  return pinMatch(id, pinned);
});
