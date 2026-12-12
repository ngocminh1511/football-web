import { handle, promptVersion } from "@/backend/api";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => promptVersion((await ctx.params).id));
