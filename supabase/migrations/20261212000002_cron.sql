-- Lịch chạy việc nền bằng Supabase Cron (pg_cron + pg_net).
--
-- TRƯỚC KHI CHẠY FILE NÀY, lưu hai giá trị vào Vault (SQL Editor):
--   select vault.create_secret('https://<ten-du-an>.vercel.app', 'app_url');
--   select vault.create_secret('<giá trị CRON_SECRET trên Vercel>', 'cron_secret');
-- Đổi giá trị sau này: vault.update_secret(id, new_secret).

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.call_job(job text)
returns bigint language sql security definer set search_path = public as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/cron/' || job,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000
  );
$$;
revoke all on function public.call_job(text) from public, anon, authenticated;

-- Gỡ lịch cũ cùng tên nếu chạy lại file.
do $$
declare j text;
begin
  foreach j in array array['fw-schedule','fw-stats','fw-odds','fw-settle','fw-cleanup','fw-backfill','fw-analyze','fw-net-cleanup'] loop
    perform cron.unschedule(j) where exists (select 1 from cron.job where jobname = j);
  end loop;
end $$;

-- Tần suất chọn cho gói iSports 200 lượt/ngày (ước tính trong ngoặc). Việc không có gì làm thì không gọi iSports.
-- Lịch trận: mỗi giờ, mỗi ngày (hôm kia … 6 ngày tới) chỉ lấy 1 lần/ngày        (~9 lượt)
select cron.schedule('fw-schedule', '7 * * * *',    $$ select public.call_job('schedule') $$);
-- Chỉ số hôm qua + hôm kia, 08:20 giờ Việt Nam                                    (2 lượt)
select cron.schedule('fw-stats',    '20 1 * * *',   $$ select public.call_job('stats') $$);
-- Kèo trận theo dõi/đã phân tích sắp đá trong 2 giờ tới                          (~12 lượt mỗi trận)
select cron.schedule('fw-odds',     '2-59/30 * * * *', $$ select public.call_job('odds') $$);
-- Kết quả trận theo dõi/có nhận định (từ 105 phút sau giờ đá) rồi chấm            (1–3 lượt mỗi đợt trận)
select cron.schedule('fw-settle',   '*/15 * * * *', $$ select public.call_job('settle') $$);
select cron.schedule('fw-cleanup',  '30 20 * * *',  $$ select public.call_job('cleanup') $$);  -- 03:30 giờ Việt Nam
-- backfill chỉ làm việc khi có hàng đợi (bấm "Nạp bù" trong Cài đặt), mỗi lần một ngày.
select cron.schedule('fw-backfill', '1-59/2 * * * *', $$ select public.call_job('backfill') $$);
-- Hẹn phân tích AI: kiểm tra đội hình, chạy phân tích, gửi thông báo                (~7 lượt mỗi trận hẹn)
select cron.schedule('fw-analyze',  '4-59/5 * * * *', $$ select public.call_job('analyze') $$);

-- Dọn bảng phản hồi của pg_net (giữ 1 ngày).
select cron.schedule('fw-net-cleanup', '15 * * * *',
  $$ delete from net._http_response where created < now() - interval '1 day' $$);
