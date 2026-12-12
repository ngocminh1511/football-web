-- Nhiều khóa API cho mỗi nhà cung cấp; mỗi nhà cung cấp có đúng một khóa "đang dùng".
-- Chạy một lần trong Supabase SQL Editor. Khóa cũ trong bảng secrets được chuyển sang.

create table if not exists public.api_keys (
  id          uuid primary key default gen_random_uuid(),
  provider    text not null check (provider in ('isports','claude','gemini')),
  label       text not null default '',
  cipher      text not null,
  iv          text not null,
  tag         text not null,
  last4       text not null,
  is_active   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Mỗi nhà cung cấp chỉ một khóa đang dùng.
create unique index if not exists api_keys_one_active on public.api_keys (provider) where is_active;
create index if not exists api_keys_provider on public.api_keys (provider, created_at);

alter table public.api_keys enable row level security;
revoke all on public.api_keys from public, anon, authenticated;
grant all on public.api_keys to service_role;

-- Chuyển khóa cũ (nếu có) sang bảng mới, đặt làm khóa đang dùng.
do $$
begin
  if to_regclass('public.secrets') is not null then
    insert into public.api_keys (provider, label, cipher, iv, tag, last4, is_active, created_at, updated_at)
    select s.name, 'Khóa 1', s.cipher, s.iv, s.tag, s.last4, true, s.updated_at, s.updated_at
    from public.secrets s
    where not exists (select 1 from public.api_keys k where k.provider = s.name);
    drop table public.secrets;
  end if;
end $$;
