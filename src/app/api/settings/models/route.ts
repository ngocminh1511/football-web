import { HttpError, handle, listProviderModels } from "@/backend/api";
import { PROVIDERS, type Provider } from "@/shared/constants";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/settings/models?provider=claude|gemini — danh sách model lấy bằng khóa đã lưu. */
export const GET = handle(async (req: Request) => {
  const provider = new URL(req.url).searchParams.get("provider");
  if (!PROVIDERS.includes(provider as Provider)) throw new HttpError(400, "provider phải là claude hoặc gemini.");
  return listProviderModels(provider as Provider);
});
