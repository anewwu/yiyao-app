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
