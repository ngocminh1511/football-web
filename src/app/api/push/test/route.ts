import { handle, sendTestPush } from "@/backend/api";

export const POST = handle(async () => sendTestPush());
