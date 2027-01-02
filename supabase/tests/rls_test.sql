-- Trader isolation and role tests. Any failure aborts with an error.
\set ON_ERROR_STOP on
\set QUIET on

create schema t;
grant usage on schema t to authenticated, anon;

create function t.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'pass: %', label;
end $$;
-- Passes only when the statement is rejected or changes no rows.
create function t.denied(stmt text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
  exception when insufficient_privilege or check_violation or foreign_key_violation or no_data_found then
    raise notice 'pass: %', label; return;
  end;
  if n = 0 then raise notice 'pass: %', label; return; end if;
  raise exception 'FAIL: % (% rows affected)', label, n;
end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'bea@test.local', '{"role":"admin","status":"active"}'),
  ('00000000-0000-0000-0000-00000000000c', 'cal@test.local', '{}');

select t.check((select count(*) = 3 and bool_and(role = 'trader' and status = 'pending') from public.profiles),
  'new users are pending traders, whatever their metadata claims');
select public.promote_to_admin('admin@test.local');
update public.profiles set status = 'active' where email <> 'admin@test.local';

\set admin '00000000-0000-0000-0000-00000000000a'
\set bea '00000000-0000-0000-0000-00000000000b'
\set cal '00000000-0000-0000-0000-00000000000c'

-- Bea creates private records
set role authenticated;
set request.jwt.claim.sub = :'bea';
insert into public.trades (id, trade_date, instrument, direction, timeframe, entry_price)
  values ('10000000-0000-0000-0000-000000000001', '2026-12-01', 'EURUSD', 'buy', '1H', 1.05);
insert into public.journal_entries (entry_date, title) values ('2026-12-01', 'private');
insert into public.market_analyses (analysis_date, instrument) values ('2026-12-01', 'DXY');
insert into public.books (id, title) values ('20000000-0000-0000-0000-000000000001', 'Bea book');
insert into public.book_notes (book_id, body) values ('20000000-0000-0000-0000-000000000001', 'secret');
insert into public.backtest_projects (id, name, year, instrument, strategy, start_date, end_date)
  values ('30000000-0000-0000-0000-000000000001', 'p', 2025, 'EURUSD', 's', '2025-01-01', '2025-01-31');
insert into storage.objects (bucket_id, name) values ('screenshots', :'bea' || '/a.png'), ('journal', :'bea' || '/j.pdf');

select t.denied($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'trader cannot make self admin');
select t.denied($$update public.profiles set status = 'active' where id = auth.uid()$$, 'trader cannot change own status');
select t.denied($$update public.profiles set can_view_journals = true where id = auth.uid()$$, 'trader cannot grant self journal access');
select t.denied($$insert into public.profiles (id, email, role) values (gen_random_uuid(), 'x', 'admin')$$, 'trader cannot insert profiles');
select t.denied($$select public.promote_to_admin('bea@test.local')$$, 'trader cannot call promote_to_admin');
select t.denied($$select public.admin_update_trader(auth.uid(), 'x', 'active', true)$$, 'trader cannot call admin_update_trader');
select t.denied($$insert into public.news_events (title, currency, published_on, is_shared) values ('x','USD','2026-01-01',true)$$, 'trader cannot publish shared news');
select t.denied($$insert into public.shared_resources (title) values ('x')$$, 'trader cannot create shared resources');
select t.denied($$insert into public.activity_logs (action, entity) values ('x','y')$$, 'trader cannot forge audit entries');
select t.denied($$delete from public.activity_logs$$, 'trader cannot delete audit entries');
select t.denied($$insert into public.backtest_trades (project_id, instrument, historical_date, timeframe, direction, entry_price)
  values ('30000000-0000-0000-0000-000000000001','GBPUSD','2025-01-02','1H','buy',1.2)$$, 'backtest trade must match project instrument');
select t.check((select count(*) = 1 from public.profiles), 'trader sees only own profile');
select t.check((select count(*) = 0 from public.activity_logs), 'trader cannot read audit log');

-- Cal tries to reach Bea's data
set request.jwt.claim.sub = :'cal';
select t.check((select count(*) = 0 from public.trades), 'other trader: trades hidden');
select t.check((select count(*) = 0 from public.journal_entries), 'other trader: journal hidden');
select t.check((select count(*) = 0 from public.market_analyses), 'other trader: private analysis hidden');
select t.check((select count(*) = 0 from public.books), 'other trader: private books hidden');
select t.check((select count(*) = 0 from public.book_notes), 'other trader: reading notes hidden');
select t.check((select count(*) = 0 from public.backtest_projects), 'other trader: backtests hidden');
select t.check((select count(*) = 0 from storage.objects), 'other trader: files hidden');
select t.denied($$update public.trades set notes = 'x'$$, 'other trader cannot edit trades');
select t.denied($$delete from public.trades$$, 'other trader cannot delete trades');
select t.denied($$insert into public.trades (owner_id, trade_date, instrument, direction, timeframe, entry_price)
  values ('00000000-0000-0000-0000-00000000000b','2026-12-01','EURUSD','buy','1H',1)$$, 'cannot create records as someone else');
select t.denied($$insert into public.trade_attachments (trade_id, kind, storage_path)
  values ('10000000-0000-0000-0000-000000000001','before', auth.uid()::text || '/x.png')$$, 'cannot attach to another trader''s trade');
select t.denied($$insert into public.book_notes (book_id, body) values ('20000000-0000-0000-0000-000000000001','x')$$, 'cannot annotate an invisible book');
select t.denied($$insert into storage.objects (bucket_id, name) values ('screenshots','00000000-0000-0000-0000-00000000000b/evil.png')$$, 'cannot upload into another folder');

-- Admin review rights and limits
set request.jwt.claim.sub = :'admin';
select t.check((select count(*) = 3 from public.profiles), 'admin sees all profiles');
select t.check((select count(*) = 1 from public.trades), 'admin can review trades');
select t.check((select count(*) = 0 from public.journal_entries), 'admin without permission cannot read journals');
select t.check((select count(*) = 0 from public.book_notes), 'admin cannot read reading notes');
select t.check((select count(*) = 0 from public.market_analyses), 'admin cannot read private analysis');
select t.check((select count(*) = 1 from storage.objects), 'admin sees screenshots but not journal files');
select t.denied($$update public.trades set notes = 'x'$$, 'admin cannot edit trader records');
select t.denied($$update public.profiles set role = 'admin' where id <> auth.uid()$$, 'admin cannot set roles through the API');
select t.denied($$update public.profiles set can_view_journals = true where id = auth.uid()$$, 'admin cannot self-grant journal access');
select t.denied($$select public.admin_update_trader(auth.uid(), 'x', 'suspended', true)$$, 'admin cannot suspend an admin account');
select public.admin_update_trader(:'bea', 'Bea', 'suspended', true);
select t.check((select count(*) = 1 from public.activity_logs where action = 'admin_update'), 'admin change is audited');

-- Suspended trader loses access immediately
set request.jwt.claim.sub = :'bea';
select t.check((select count(*) = 0 from public.trades), 'suspended trader cannot read own trades');
select t.check((select count(*) = 0 from storage.objects), 'suspended trader cannot read files');
select t.denied($$insert into public.goals (kind, title) values ('study','x')$$, 'suspended trader cannot write');
select t.denied($$update public.profiles set full_name = 'x'$$, 'suspended trader cannot edit profile');
select t.check((select status = 'suspended' from public.profiles), 'suspended trader can read own status');

-- Phase 4: templates and shared analyses
reset role;
update public.profiles set status = 'active' where id = :'bea';
set role authenticated;
set request.jwt.claim.sub = :'bea';
insert into public.analysis_templates (name) values ('mine');
insert into public.market_analyses (analysis_date, instrument, visibility, screenshot_path)
  values ('2026-12-02', 'EURUSD', 'shared', :'bea' || '/shared.png');
insert into storage.objects (bucket_id, name) values ('screenshots', :'bea' || '/shared.png');
set request.jwt.claim.sub = :'cal';
select t.check((select count(*) = 0 from public.analysis_templates), 'other trader: templates hidden');
select t.check((select count(*) = 1 from public.market_analyses), 'shared analysis is visible');
select t.check((select count(*) = 1 from storage.objects where bucket_id = 'screenshots'), 'only the shared screenshot is visible');
select t.check((select full_name from public.shared_authors()) = 'Bea', 'author name of shared analysis is available');
select t.denied($$update public.market_analyses set observations = 'x'$$, 'shared analysis is read only for others');
select t.denied($$delete from storage.objects$$, 'shared screenshot cannot be deleted by others');
set request.jwt.claim.sub = :'admin';
select t.check((select count(*) = 0 from public.analysis_templates), 'admin cannot read templates');
set request.jwt.claim.sub = :'bea';
update public.market_analyses set visibility = 'private';
set request.jwt.claim.sub = :'cal';
select t.check((select count(*) = 0 from storage.objects), 'making it private hides the screenshot again');
select t.check((select count(*) = 0 from public.shared_authors()), 'and the author name');

-- Prop firm rule sets: the owner's, readable by an administrator, nobody else.
set request.jwt.claim.sub = :'bea';
insert into public.prop_firms (name, account_size, risk_pct, max_loss_pct) values ('Bea rules', 100000, 1, 10);
set request.jwt.claim.sub = :'cal';
select t.check((select count(*) = 0 from public.prop_firms), 'a trader cannot read another trader''s rules');
set request.jwt.claim.sub = :'admin';
select t.check((select count(*) = 1 from public.prop_firms), 'admin can read rules');
set request.jwt.claim.sub = :'bea';
select t.denied($$update public.prop_firms set max_loss_pct = 100$$, 'a trader cannot change rules');
select t.denied($$delete from public.prop_firms$$, 'a trader cannot delete rules');
set request.jwt.claim.sub = :'cal';
select t.denied($$update public.prop_firms set max_loss_pct = 100$$, 'nor another trader');
set request.jwt.claim.sub = :'admin';
update public.prop_firms set name = 'changed';
set request.jwt.claim.sub = :'bea';
select t.check((select name = 'changed' from public.prop_firms), 'admin can change rules');

-- Live accounts: tied to the owner's own rules, and deleting one keeps its trades.
set request.jwt.claim.sub = :'cal';
select t.denied($$insert into public.trading_accounts (name, prop_firm_id) select 'Cal live', id from (values ('00000000-0000-0000-0000-0000000000f1'::uuid)) v(id)$$, 'an account needs real rules of its owner');
set request.jwt.claim.sub = :'bea';
insert into public.trading_accounts (id, name, prop_firm_id)
  select '00000000-0000-0000-0000-0000000000f2', 'Bea live', id from public.prop_firms;
insert into public.trades (trade_date, instrument, direction, timeframe, account_id, result, profit)
  values (current_date, 'EURUSD', 'buy', '15M', '00000000-0000-0000-0000-0000000000f2', 'loss', -50);
set request.jwt.claim.sub = :'cal';
select t.check((select count(*) = 0 from public.trading_accounts), 'a trader cannot read another trader''s account');
set request.jwt.claim.sub = :'bea';
select t.denied($$update public.trading_accounts set name = 'x'$$, 'a trader cannot change a live account');
select t.denied($$delete from public.trading_accounts$$, 'a trader cannot delete a live account');
set request.jwt.claim.sub = :'admin';
update public.trading_accounts set name = 'renamed' where id = '00000000-0000-0000-0000-0000000000f2';
select t.check((select name = 'renamed' from public.trading_accounts), 'admin can change a live account');
delete from public.trading_accounts where id = '00000000-0000-0000-0000-0000000000f2';
set request.jwt.claim.sub = :'bea';
select t.check((select count(*) = 0 from public.trading_accounts), 'admin can delete a live account');
select t.check((select count(*) = 1 from public.trades where profit = -50 and account_id is null), 'deleting an account keeps its trades');

reset role;
set role anon;
set request.jwt.claim.sub = '';
select t.denied($$select * from public.profiles$$, 'anonymous cannot read profiles');
select t.denied($$select * from public.trades$$, 'anonymous cannot read trades');
select t.denied($$select public.is_admin()$$, 'anonymous cannot call helpers');
select t.denied($$select * from public.shared_authors()$$, 'anonymous cannot list authors');
select t.denied($$select * from public.analysis_templates$$, 'anonymous cannot read templates');
reset role;
