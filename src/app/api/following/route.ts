import { getFollowing, handle } from "@/backend/api";

export const dynamic = "force-dynamic";

export const GET = handle(async () => getFollowing());
