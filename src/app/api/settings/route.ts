import { getSettingsPage, handle, parseBody, saveAppSettings } from "@/backend/api";
import { appSettingsSchema } from "@/shared/schemas";

export const dynamic = "force-dynamic";

export const GET = handle(async () => getSettingsPage());

export const PUT = handle(async (req: Request) => {
  await saveAppSettings(await parseBody(req, appSettingsSchema.partial()));
  return getSettingsPage();
});
