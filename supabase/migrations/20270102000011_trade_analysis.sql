-- The trader's written analysis before and after a journal trade. Safe to run more than once.
alter table public.trades add column if not exists before_analysis text check (char_length(before_analysis) <= 5000);
alter table public.trades add column if not exists after_analysis text check (char_length(after_analysis) <= 5000);
