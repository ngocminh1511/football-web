import { analyzeMatch, handle, parseBody, parseId } from "@/backend/api";
import { analyzeRequestSchema } from "@/shared/schemas";

export const maxDuration = 300;

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  return analyzeMatch(id, await parseBody(req, analyzeRequestSchema));
});
