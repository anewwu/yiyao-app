-- 新專案若沒勾「自動開放新資料表給 API」，要手動授權。
-- 登入的使用者只能讀（RLS 再限制成只看得到自己的）；寫入一律由 Edge Function 用 service role 進行。
grant usage on schema public to anon, authenticated, service_role;
grant select on public.readings to authenticated;
grant all on public.readings to service_role;
