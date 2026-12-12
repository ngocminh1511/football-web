-- Bảng chính của web theo dõi và phân tích trận bóng.
-- Mọi bảng bật Row Level Security và KHÔNG có luật cho trình duyệt:
-- chỉ máy chủ (dùng SUPABASE_SECRET_KEY) đọc và ghi được.

create extension if not exists pgcrypto;

-- Giải đấu ---------------------------------------------------------------
create table public.leagues (
  id          bigint primary key,
  name        text not null,
  short_name  text,
  color       text,
  is_starred  boolean not null default false,
  priority    integer not null default 0,
  updated_at  timestamptz not null default now()
);

-- Trận ------------------------------------------------------------------
create table public.matches (
  id               bigint primary key,
  league_id        bigint references public.leagues(id),
  kickoff_utc      timestamptz not null,
  status           integer not null default 0,
  home_id          bigint,
  home_name        text not null,
  away_id          bigint,
  away_name        text not null,
  home_score       integer,
  away_score       integer,
  home_half_score  integer,
  away_half_score  integer,
  home_corners     integer,
  away_corners     integer,
  home_rank        text,
  away_rank        text,
  neutral          boolean not null default false,
  weather          text,
  temperature      text,
  round            text,
  location         text,
  source_updated   text,           -- updateTime của iSports, chỉ ghi khi đổi
  is_pinned        boolean not null default false,
  updated_at       timestamptz not null default now()
);
create index matches_kickoff_idx on public.matches (kickoff_utc);
create index matches_league_kickoff_idx on public.matches (league_id, kickoff_utc);
create index matches_home_idx on public.matches (home_id, kickoff_utc);
create index matches_away_idx on public.matches (away_id, kickoff_utc);
create index matches_pinned_idx on public.matches (is_pinned) where is_pinned;

-- Chỉ số sau trận ----------------------------------------------------------
create table public.match_stats (
  match_id         bigint primary key references public.matches(id) on delete cascade,
  home_xg          numeric,
  away_xg          numeric,
  home_xgot        numeric,
  away_xgot        numeric,
  home_shots       integer,
  away_shots       integer,
  home_shots_on    integer,
  away_shots_on    integer,
  home_corners     integer,
  away_corners     integer,
  home_possession  numeric,
  away_possession  numeric,
  home_big_chances integer,
  away_big_chances integer,
  home_box_shots   integer,
  away_box_shots   integer,
  raw              jsonb,
  updated_at       timestamptz not null default now()
);

-- Kèo theo thời gian ----------------------------------------------------
-- market: ah_goals | ou_goals | ah_corners | ou_corners
-- price_a: chủ (chấp) hoặc tài; price_b: khách hoặc xỉu. Giá kiểu Hồng Kông.
-- line giữ nguyên dấu iSports: số dương là chủ nhà chấp.
create table public.odds_snapshots (
  id            bigserial primary key,
  match_id      bigint not null references public.matches(id) on delete cascade,
  company_id    integer not null,
  market        text not null check (market in ('ah_goals','ou_goals','ah_corners','ou_corners')),
  line          numeric,
  price_a       numeric,
  price_b       numeric,
  open_line     numeric,
  open_price_a  numeric,
  open_price_b  numeric,
  changed_at    timestamptz not null,
  recorded_at   timestamptz not null default now(),
  unique (match_id, company_id, market, changed_at)
);
create index odds_match_idx on public.odds_snapshots (match_id, market, changed_at desc);

-- Cache phản hồi iSports và mốc giới hạn gọi -------------------------------
create table public.api_cache (
  key         text primary key,
  body        jsonb,
  fetched_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index api_cache_expires_idx on public.api_cache (expires_at);

-- Prompt ----------------------------------------------------------------
create table public.prompts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  league_id   bigint references public.leagues(id) on delete set null,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index prompts_one_default on public.prompts (is_default) where is_default;

create table public.prompt_versions (
  id          uuid primary key default gen_random_uuid(),
  prompt_id   uuid not null references public.prompts(id) on delete cascade,
  version     integer not null,
  content     text not null,
  created_at  timestamptz not null default now(),
  unique (prompt_id, version)
);

-- Phân tích AI ------------------------------------------------------------
create table public.analyses (
  id                 uuid primary key default gen_random_uuid(),
  match_id           bigint not null references public.matches(id) on delete cascade,
  provider           text not null check (provider in ('claude','gemini')),
  model              text not null,
  prompt_version_id  uuid references public.prompt_versions(id) on delete set null,
  input              jsonb not null,
  input_hash         text not null,
  prompt_text        text not null,
  output             jsonb,
  error              text,
  created_at         timestamptz not null default now()
);
create index analyses_match_idx on public.analyses (match_id, created_at desc);
create index analyses_hash_idx on public.analyses (input_hash);

-- Nhận định (của bạn và của AI) -------------------------------------------
create table public.picks (
  id             uuid primary key default gen_random_uuid(),
  match_id       bigint not null references public.matches(id) on delete cascade,
  analysis_id    uuid references public.analyses(id) on delete set null,
  prompt_id      uuid references public.prompts(id) on delete set null,
  source         text not null check (source in ('me','claude','gemini')),
  market         text not null check (market in ('ah_goals','ou_goals','ah_corners','ou_corners')),
  selection      text not null check (selection in ('home','away','over','under')),
  line           numeric not null,
  price          numeric not null,
  confidence     integer,
  note           text,
  kickoff_utc    timestamptz not null,
  league_id      bigint,
  closing_line   numeric,
  closing_price  numeric,
  result         text check (result in ('win','half_win','push','half_lose','lose','void')),
  profit         numeric,
  created_at     timestamptz not null default now(),
  settled_at     timestamptz
);
create index picks_match_idx on public.picks (match_id);
create index picks_unsettled_idx on public.picks (kickoff_utc) where result is null;
create unique index picks_me_unique on public.picks (match_id, market) where source = 'me';

-- Khóa API đã mã hóa (AES-256-GCM) ----------------------------------------
create table public.secrets (
  name        text primary key check (name in ('isports','claude','gemini')),
  cipher      text not null,
  iv          text not null,
  tag         text not null,
  last4       text not null,
  updated_at  timestamptz not null default now()
);

-- Cài đặt và nhật ký việc nền ---------------------------------------------
create table public.settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

create table public.job_logs (
  id           bigserial primary key,
  job          text not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  ok           boolean,
  result       jsonb,
  error        text
);
create index job_logs_job_idx on public.job_logs (job, started_at desc);

-- RLS: bật cho mọi bảng, không tạo policy -----------------------------------
alter table public.leagues          enable row level security;
alter table public.matches          enable row level security;
alter table public.match_stats      enable row level security;
alter table public.odds_snapshots   enable row level security;
alter table public.api_cache        enable row level security;
alter table public.prompts          enable row level security;
alter table public.prompt_versions  enable row level security;
alter table public.analyses         enable row level security;
alter table public.picks            enable row level security;
alter table public.secrets          enable row level security;
alter table public.settings         enable row level security;
alter table public.job_logs         enable row level security;

-- Hàm tiện ích, chỉ máy chủ gọi -------------------------------------------
create or replace function public.db_size_bytes()
returns bigint language sql security definer set search_path = public as $$
  select pg_database_size(current_database());
$$;

-- Xóa trận cũ hơn mốc, không thuộc giải gắn sao, không có phân tích hay nhận định.
create or replace function public.cleanup_old_matches(cutoff timestamptz)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.matches m
  where m.kickoff_utc < cutoff
    and not m.is_pinned
    and not exists (select 1 from public.leagues l where l.id = m.league_id and l.is_starred)
    and not exists (select 1 from public.analyses a where a.match_id = m.id)
    and not exists (select 1 from public.picks p where p.match_id = m.id);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.db_size_bytes() from public, anon, authenticated;
revoke all on function public.cleanup_old_matches(timestamptz) from public, anon, authenticated;

-- Máy chủ dùng SUPABASE_SECRET_KEY (vai trò service_role): cấp quyền rõ ràng,
-- để chạy được dù có bật "Grant API access to new tables automatically" hay không.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.db_size_bytes() to service_role;
grant execute on function public.cleanup_old_matches(timestamptz) to service_role;

-- Prompt mặc định ----------------------------------------------------------
with p as (
  insert into public.prompts (name, is_default) values ('Mặc định', true) returning id
)
insert into public.prompt_versions (prompt_id, version, content)
select id, 1, $prompt$Bạn là chuyên gia phân tích bóng đá theo số liệu. Hãy nhận định trước trận cho bốn loại kèo: chấp bàn (ah_goals), tài xỉu bàn (ou_goals), chấp phạt góc (ah_corners), tài xỉu phạt góc (ou_corners).

Quy ước: mốc chấp ghi theo góc nhìn đội chủ nhà, số âm nghĩa là chủ nhà chấp (ví dụ -0.75 là chủ chấp 3/4). Giá là kiểu Hồng Kông.

## Trận
{{tran}}

## Kèo
{{keo}}

## Trung bình giải
{{trung_binh_giai}}

## Số liệu hai đội
{{so_lieu}}

## Phong độ
{{phong_do}}

## Đội hình
{{doi_hinh}}

## Động lực
{{dong_luc}}

## Đối đầu
{{doi_dau}}

## Thời tiết
{{thoi_tiet}}

## Xác suất do code tính (mô hình Poisson nền, chỉ tham khảo)
{{xac_suat}}

Yêu cầu:
- Chỉ dùng số liệu ở trên, không bịa thêm. Phần ghi "KHÔNG CÓ" là thiếu dữ liệu, liệt kê vào missing_data.
- Với mỗi loại kèo, chọn home/away (kèo chấp) hoặc over/under (tài xỉu), hoặc skip nếu không có lợi thế rõ.
- line và price phải lấy đúng một cặp mốc và giá có trong phần Kèo ở trên, ghi đúng như hiển thị (kèo chấp theo góc nhìn chủ nhà). Với chọn away, price là giá đội khách; với under, price là giá xỉu.
- confidence từ 1 (rất yếu) đến 5 (rất mạnh).
- Trả về đúng JSON theo mẫu, không thêm chữ nào ngoài JSON.
$prompt$
from p;
