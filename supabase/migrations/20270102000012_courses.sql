-- Courses: shared links can be grouped into a course and ordered. Safe to run more than once.
alter table public.shared_resources add column if not exists course text check (char_length(course) <= 120);
alter table public.shared_resources add column if not exists position int not null default 0;
