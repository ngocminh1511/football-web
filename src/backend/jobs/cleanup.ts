import "server-only";
import { deleteExpiredCache } from "../db/cache";
import { deleteOldJobLogs } from "../db/job-logs";
import { cleanupOldMatches, dbSizeBytes } from "../db/maintenance";
import { setSetting } from "../db/settings";

/**
 * Mỗi ngày: xóa cache hết hạn, log cũ hơn 30 ngày, trận cũ hơn 90 ngày không thuộc giải gắn sao
 * và không có nhận định. Đo dung lượng để cảnh báo khi vượt 400 MB.
 */
export async function cleanupJob() {
  const cache = await deleteExpiredCache();
  const logs = await deleteOldJobLogs(new Date(Date.now() - 30 * 86_400_000).toISOString());
  const matches = await cleanupOldMatches(new Date(Date.now() - 90 * 86_400_000).toISOString());
  const mb = (await dbSizeBytes()) / 1024 / 1024;
  await setSetting("db_size", { mb, at: new Date().toISOString() });
  return { cache, logs, matches, dbSizeMb: Math.round(mb) };
}
