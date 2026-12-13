-- Hẹn giờ phân tích AI và thông báo đẩy (Web Push).

-- Mỗi trận tối đa một lịch hẹn.
-- mode: lineup   = chạy khi có đội hình (muộn nhất 30 phút trước giờ bóng lăn)
--       before30 = chạy lúc 30 phút trước giờ bóng lăn
-- status: pending → running → done | failed | cancelled | missed
create table if not exists public.scheduled_analyses (
  match_id          bigint primary key references public.matches(id) on delete cascade,
  mode              text not null check (mode in ('lineup', 'before30')),
  provider          text,
  model             text,
  prompt_version_id uuid,
  status            text not null default 'pending'
                    check (status in ('pending', 'running', 'done', 'failed', 'cancelled', 'missed')),
  kickoff_utc       timestamptz not null,
  analysis_id       uuid,
  error             text,
  ran_at            timestamptz,
  notified_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists scheduled_analyses_pending_idx
  on public.scheduled_analyses (kickoff_utc) where status in ('pending', 'running');
alter table public.scheduled_analyses enable row level security;

-- Thiết bị nhận thông báo (mỗi trình duyệt một dòng).
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz
);
alter table public.push_subscriptions enable row level security;
