-- Sprint 3 / Visits v2: visit fields, medicines, tests, and private test reports. Run after 0002_visits.sql.

alter table public.visits
  add column if not exists visit_time text not null default '' check (visit_time = '' or visit_time ~ '^\d{2}:\d{2}$'),
  add column if not exists symptoms text not null default '' check (char_length(symptoms) <= 2000),
  add column if not exists diagnosis text not null default '' check (char_length(diagnosis) <= 200),
  add column if not exists follow_up_date date check (follow_up_date is null or follow_up_date >= date '1990-01-01'),
  add column if not exists verified_doctor boolean not null default false;

create table public.visit_medicines (
  id         uuid primary key default gen_random_uuid(),
  visit_id   uuid not null references public.visits(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  label      text not null check (char_length(label) between 1 and 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index visit_medicines_visit_idx on public.visit_medicines (visit_id, sort_order);
create index visit_medicines_user_idx on public.visit_medicines (user_id);

alter table public.visit_medicines enable row level security;
revoke all on public.visit_medicines from anon, authenticated;
grant select on public.visit_medicines to authenticated;
create policy "read own visit medicines" on public.visit_medicines for select to authenticated using (user_id = auth.uid());

create table public.visit_tests (
  id           uuid primary key default gen_random_uuid(),
  visit_id     uuid not null references public.visits(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 200),
  planned_date date check (planned_date is null or planned_date >= date '1990-01-01'),
  report_path  text,   -- private bucket path, never sent to the browser
  report_name  text check (report_name is null or char_length(report_name) <= 200),
  report_kind  text check (report_kind is null or report_kind in ('img', 'pdf')),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index visit_tests_visit_idx on public.visit_tests (visit_id, sort_order);
create index visit_tests_user_idx on public.visit_tests (user_id);

alter table public.visit_tests enable row level security;
revoke all on public.visit_tests from anon, authenticated;
grant select on public.visit_tests to authenticated;
create policy "read own visit tests" on public.visit_tests for select to authenticated using (user_id = auth.uid());

-- Private bucket for test reports (cleaned JPEG images and PDFs). Server service role only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reports', 'reports', false, 4194304, array['image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
