-- A journal record can be saved without prices. Safe to run again.
alter table public.trades alter column entry_price drop not null;
