-- NETFLEX: close the public RLS policies.
-- Run this in the Supabase SQL editor on an existing project.
-- Safe to re-run. Does not delete accounts or watch data.
--
-- After this script:
--   * the anon key cannot read or write netflex_accounts, netflex_watchlist,
--     or netflex_watch_history (so password_hash is not exposed);
--   * a Supabase Auth JWT can read/write only library rows whose user_id
--     equals auth.uid()::text;
--   * legacy ids (user_*, google_*) do not match auth.uid(), so those rows
--     stay unreachable from the browser;
--   * the service role still bypasses RLS. Keep SUPABASE_SERVICE_ROLE_KEY
--     on the server only. Never put it in a VITE_ variable.

alter table public.netflex_watchlist enable row level security;
alter table public.netflex_watch_history enable row level security;
alter table public.netflex_accounts enable row level security;

drop policy if exists "Allow all public on watchlist" on public.netflex_watchlist;
drop policy if exists "Allow all public on watch history" on public.netflex_watch_history;
drop policy if exists "Allow all public on accounts" on public.netflex_accounts;
drop policy if exists "watchlist_owner_select" on public.netflex_watchlist;
drop policy if exists "watchlist_owner_insert" on public.netflex_watchlist;
drop policy if exists "watchlist_owner_update" on public.netflex_watchlist;
drop policy if exists "watchlist_owner_delete" on public.netflex_watchlist;
drop policy if exists "history_owner_select" on public.netflex_watch_history;
drop policy if exists "history_owner_insert" on public.netflex_watch_history;
drop policy if exists "history_owner_update" on public.netflex_watch_history;
drop policy if exists "history_owner_delete" on public.netflex_watch_history;

revoke all on table public.netflex_accounts from public, anon, authenticated;
revoke all on table public.netflex_watchlist from public, anon, authenticated;
revoke all on table public.netflex_watch_history from public, anon, authenticated;

grant select, insert, update, delete on table public.netflex_watchlist to authenticated;
grant select, insert, update, delete on table public.netflex_watch_history to authenticated;

create policy "watchlist_owner_select" on public.netflex_watchlist
  for select to authenticated using (user_id = (select auth.uid())::text);
create policy "watchlist_owner_insert" on public.netflex_watchlist
  for insert to authenticated with check (user_id = (select auth.uid())::text);
create policy "watchlist_owner_update" on public.netflex_watchlist
  for update to authenticated
  using (user_id = (select auth.uid())::text)
  with check (user_id = (select auth.uid())::text);
create policy "watchlist_owner_delete" on public.netflex_watchlist
  for delete to authenticated using (user_id = (select auth.uid())::text);

create policy "history_owner_select" on public.netflex_watch_history
  for select to authenticated using (user_id = (select auth.uid())::text);
create policy "history_owner_insert" on public.netflex_watch_history
  for insert to authenticated with check (user_id = (select auth.uid())::text);
create policy "history_owner_update" on public.netflex_watch_history
  for update to authenticated
  using (user_id = (select auth.uid())::text)
  with check (user_id = (select auth.uid())::text);
create policy "history_owner_delete" on public.netflex_watch_history
  for delete to authenticated using (user_id = (select auth.uid())::text);
