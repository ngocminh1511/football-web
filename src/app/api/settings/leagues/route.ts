import { handle, parseBody, updateLeague } from "@/backend/api";
import { leagueUpdateSchema } from "@/shared/schemas";

export const PUT = handle(async (req: Request) => {
  const { id, ...patch } = await parseBody(req, leagueUpdateSchema);
  await updateLeague(id, patch);
  return { ok: true };
});
