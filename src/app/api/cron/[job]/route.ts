import { HttpError, handle, runNamedJob } from "@/backend/api";
import { JOBS, type JobName } from "@/shared/constants";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export const POST = handle(
  async (_req: Request, ctx: { params: Promise<{ job: string }> }) => {
    const { job } = await ctx.params;
    if (!JOBS.includes(job as JobName)) throw new HttpError(404, "Không có việc này.");
    return runNamedJob(job as JobName);
  },
  { auth: "cron" },
);
