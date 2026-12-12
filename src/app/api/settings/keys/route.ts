import { addApiKey, handle, listApiKeys, parseBody } from "@/backend/api";
import { apiKeyCreateSchema } from "@/shared/schemas";

export const GET = handle(async () => listApiKeys());

export const POST = handle(async (req: Request) => addApiKey(await parseBody(req, apiKeyCreateSchema)));
