// Chạy các file supabase/migrations/*.sql chưa chạy, theo thứ tự tên file.
// Dùng: npm run db:migrate           (bỏ qua file cron, chỉ chạy khi đã deploy)
//       npm run db:migrate -- --cron (chạy cả file cron)
//       npm run db:migrate -- --status
// Cần SUPABASE_DB_URL trong .env.local (Supabase → Connect → Session pooler).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.SUPABASE_DB_URL;
if (!url || url.includes("[YOUR-PASSWORD]")) {
  console.error("Thiếu SUPABASE_DB_URL trong .env.local (Supabase → Connect → Session pooler, thay [YOUR-PASSWORD] bằng mật khẩu database).");
  process.exit(1);
}
const args = new Set(process.argv.slice(2));
const dir = join(process.cwd(), "supabase", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(`create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now());
    alter table public._migrations enable row level security;`);
  let done = new Set((await client.query("select name from public._migrations")).rows.map((r) => r.name));

  // Lần đầu dùng lệnh này: các file đã chạy tay trước đó được ghi nhận, không chạy lại.
  if (done.size === 0) {
    const has = async (t) => (await client.query("select to_regclass($1) as t", [t])).rows[0].t !== null;
    const baseline = [];
    if (await has("public.matches")) baseline.push(files.find((f) => f.includes("_init")));
    if (await has("public.api_keys")) baseline.push(files.find((f) => f.includes("_api_keys")));
    if ((await client.query("select to_regnamespace('cron') as n")).rows[0].n &&
        (await client.query("select count(*)::int as n from cron.job where jobname like 'fw-%'").catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n > 0)
      baseline.push(files.find((f) => f.includes("_cron")));
    for (const f of baseline.filter(Boolean)) await client.query("insert into public._migrations(name) values ($1) on conflict do nothing", [f]);
    done = new Set((await client.query("select name from public._migrations")).rows.map((r) => r.name));
  }

  if (args.has("--status")) {
    for (const f of files) console.log(`${done.has(f) ? "✓ đã chạy " : "· chưa chạy"}  ${f}`);
    process.exit(0);
  }

  const pending = files.filter((f) => !done.has(f) && (args.has("--cron") || !f.includes("_cron")));
  if (pending.length === 0) console.log("Không có migration mới.");
  for (const f of pending) {
    process.stdout.write(`Chạy ${f} ... `);
    await client.query("begin");
    try {
      await client.query(readFileSync(join(dir, f), "utf8"));
      await client.query("insert into public._migrations(name) values ($1)", [f]);
      await client.query("commit");
      console.log("xong");
    } catch (e) {
      await client.query("rollback");
      console.log("LỖI");
      throw e;
    }
  }
  // Báo PostgREST (API của Supabase) đọc lại cấu trúc bảng ngay.
  await client.query("notify pgrst, 'reload schema'");
  const skipped = files.filter((f) => !done.has(f) && f.includes("_cron") && !args.has("--cron"));
  if (skipped.length) console.log(`Bỏ qua ${skipped.join(", ")} (chỉ chạy sau khi deploy, thêm --cron).`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await client.end();
}
