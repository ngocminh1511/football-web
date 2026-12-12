import { handle, testApiKey } from "@/backend/api";

export const maxDuration = 60;

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => ({
  message: await testApiKey((await ctx.params).id),
}));
