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
