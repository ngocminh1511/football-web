import { handle, parseBody, removeApiKey, updateApiKey } from "@/backend/api";
import { apiKeyUpdateSchema } from "@/shared/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  await updateApiKey((await ctx.params).id, await parseBody(req, apiKeyUpdateSchema));
  return { ok: true };
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await removeApiKey((await ctx.params).id);
  return { ok: true };
});
