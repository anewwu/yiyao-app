-- 一次建好資料庫：把整段貼到 Supabase 的 SQL Editor 執行即可（重跑也安全）。

-- ===== supabase/migrations/0001_readings.sql =====
-- 一爻之間：每一次問卦的紀錄，依 email 累積。
create table if not exists public.readings (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  question    text not null,
  nums        int[] not null check (array_length(nums, 1) = 3),
  ben         text not null,   -- 本卦全名，例如「水風井」
  zhi         text not null,   -- 之卦全名
  moving      text not null,   -- 變爻，例如「上六」
  ai          text not null default '',
  created_at  timestamptz not null default now(),
  emailed_at  timestamptz
);

create index if not exists readings_email_time on public.readings (email, created_at desc);

-- 只允許後端（service role）讀寫；App 端拿不到任何人的紀錄。
alter table public.readings enable row level security;

-- 給你自己看的名冊：每個 email 問了幾次、最近一次是什麼時候。
create or replace view public.askers with (security_invoker = true) as
select email, count(*) as total, max(created_at) as last_at
from public.readings group by email order by last_at desc;

-- ===== supabase/migrations/0002_auth_chat.sql =====
-- 改成郵箱驗證碼登入：紀錄綁定帳號，每人只能看自己的；加上追問對談。
alter table public.readings add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.readings add column if not exists chat jsonb not null default '[]'::jsonb;

-- 舊資料（登入前只填 email 的）依 email 對回帳號
update public.readings r set user_id = u.id
from auth.users u where r.user_id is null and lower(u.email) = r.email;

create index if not exists readings_user_time on public.readings (user_id, created_at desc);

-- 登入的人只能讀自己的紀錄；寫入一律由後端（service role）處理
drop policy if exists "read own readings" on public.readings;
create policy "read own readings" on public.readings
  for select to authenticated using (user_id = (select auth.uid()));

-- ===== supabase/migrations/0003_grants.sql =====
-- 新專案若沒勾「自動開放新資料表給 API」，要手動授權。
-- 登入的使用者只能讀（RLS 再限制成只看得到自己的）；寫入一律由 Edge Function 用 service role 進行。
grant usage on schema public to anon, authenticated, service_role;
grant select on public.readings to authenticated;
grant all on public.readings to service_role;
