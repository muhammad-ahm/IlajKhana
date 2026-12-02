-- Sprint 2: visit records. Run after 0001_identity.sql.
create table public.visits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  visit_date  date not null check (visit_date >= date '1990-01-01'),
  clinic      text not null check (char_length(clinic) between 2 and 100),
  doctor      text not null check (char_length(doctor) between 2 and 100),
  notes       text not null default '' check (char_length(notes) <= 2000),
  photo_path  text,   -- cleaned prescription photo, private bucket
  thumb_path  text,   -- small thumbnail for the list
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index visits_user_date_idx on public.visits (user_id, visit_date desc, created_at desc);

alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant select on public.visits to authenticated;
create policy "read own visits" on public.visits for select to authenticated using (user_id = auth.uid());
-- No insert, update or delete policies: the server writes with the service role, always filtered by the signed-in user.

-- Private bucket for prescription photos. No storage policies on purpose: only the server (service role) can read or write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prescriptions', 'prescriptions', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
