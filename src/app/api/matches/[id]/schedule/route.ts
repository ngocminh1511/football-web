import { cancelScheduledAnalysis, handle, parseBody, parseId, scheduleAnalysis } from "@/backend/api";
import { scheduleRequestSchema } from "@/shared/schemas";

/** Hẹn phân tích (khi có đội hình hoặc 30 phút trước trận). */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  return scheduleAnalysis(id, await parseBody(req, scheduleRequestSchema));
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id);
  return cancelScheduledAnalysis(id);
});
