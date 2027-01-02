-- Live prop firm accounts, recorded by hand. No broker connection. Safe to run more than once.

-- A live account follows one of its owner's prop firm rule sets.
alter table public.trading_accounts add column if not exists prop_firm_id uuid;
alter table public.trading_accounts drop constraint if exists trading_accounts_prop_firm;
alter table public.trading_accounts add constraint trading_accounts_prop_firm
  foreign key (prop_firm_id, owner_id) references public.prop_firms (id, owner_id) on delete set null (prop_firm_id);

-- The money a journal trade made or lost on its live account.
alter table public.trades add column if not exists profit numeric(12, 2);

-- Deleting an account keeps its journal trades.
alter table public.trades drop constraint if exists trades_account_id_owner_id_fkey;
alter table public.trades add constraint trades_account_id_owner_id_fkey
  foreign key (account_id, owner_id) references public.trading_accounts (id, owner_id) on delete set null (account_id);
