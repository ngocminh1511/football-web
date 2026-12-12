import { HttpError, handle, listPrompts, parseBody, removePrompt, savePrompt } from "@/backend/api";
import { promptSaveSchema } from "@/shared/schemas";

export const dynamic = "force-dynamic";

export const GET = handle(async () => listPrompts());

export const POST = handle(async (req: Request) => savePrompt(await parseBody(req, promptSaveSchema)));

export const DELETE = handle(async (req: Request) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) throw new HttpError(400, "Thiếu id.");
  return removePrompt(id);
});
