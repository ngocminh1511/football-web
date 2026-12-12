import { handle, parseBody, parseId, saveMyPick } from "@/backend/api";
import { myPickSchema } from "@/shared/schemas";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  await saveMyPick(id, await parseBody(req, myPickSchema));
  return { ok: true };
});
