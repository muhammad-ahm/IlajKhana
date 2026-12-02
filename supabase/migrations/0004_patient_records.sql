-- Full frontend features: family profiles, emergency card, reminders, and doctor share passes. Run after 0003_visits_v2.sql.

create table public.family_profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  relation   text not null check (relation in ('me', 'mother', 'father', 'spouse', 'son', 'daughter', 'other')),
  is_active  boolean not null default false,
  created_at timestamptz not null default now()
);
create index family_profiles_user_idx on public.family_profiles (user_id, created_at);
alter table public.family_profiles enable row level security;
revoke all on public.family_profiles from anon, authenticated;
grant select on public.family_profiles to authenticated;
create policy "read own family profiles" on public.family_profiles for select to authenticated using (user_id = auth.uid());

alter table public.visits
  add column if not exists profile_id uuid references public.family_profiles(id) on delete cascade;
create index if not exists visits_profile_idx on public.visits (user_id, profile_id, visit_date desc);

create table public.emergency_cards (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  blood_group   text not null default '' check (blood_group in ('', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  allergies     text[] not null default '{}',
  current_meds  text not null default '' check (char_length(current_meds) <= 500),
  contact_name  text not null default '' check (char_length(contact_name) <= 100),
  contact_phone text not null default '' check (char_length(contact_phone) <= 30),
  updated_at    timestamptz not null default now()
);
alter table public.emergency_cards enable row level security;
revoke all on public.emergency_cards from anon, authenticated;
grant select on public.emergency_cards to authenticated;
create policy "read own emergency card" on public.emergency_cards for select to authenticated using (user_id = auth.uid());

create table public.reminder_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wa      boolean not null default true,
  sms     boolean not null default true,
  email   boolean not null default false
);
alter table public.reminder_preferences enable row level security;
revoke all on public.reminder_preferences from anon, authenticated;
grant select on public.reminder_preferences to authenticated;
create policy "read own reminder preferences" on public.reminder_preferences for select to authenticated using (user_id = auth.uid());

create table public.reminders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 200),
  when_text  text not null check (char_length(when_text) between 1 and 40),
  kind       text not null check (kind in ('med', 'test', 'report', 'visit')),
  enabled    boolean not null default true,
  visit_id   uuid references public.visits(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index reminders_user_idx on public.reminders (user_id, created_at desc);
alter table public.reminders enable row level security;
revoke all on public.reminders from anon, authenticated;
grant select on public.reminders to authenticated;
create policy "read own reminders" on public.reminders for select to authenticated using (user_id = auth.uid());

create table public.share_passes (
  id         text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  visit_ids  uuid[] not null,
  status     text not null default 'active' check (status in ('active', 'revoked')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index share_passes_user_idx on public.share_passes (user_id, created_at desc);
alter table public.share_passes enable row level security;
revoke all on public.share_passes from anon, authenticated;
grant select on public.share_passes to authenticated;
create policy "read own share passes" on public.share_passes for select to authenticated using (user_id = auth.uid());

create table public.share_access_log (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  pass_id      text references public.share_passes(id) on delete set null,
  who          text not null,
  record_count integer not null default 0,
  status       text not null check (status in ('viewed', 'active', 'expired', 'revoked')),
  accessed_at  timestamptz not null default now()
);
create index share_access_log_user_idx on public.share_access_log (user_id, accessed_at desc);
alter table public.share_access_log enable row level security;
revoke all on public.share_access_log from anon, authenticated;
grant select on public.share_access_log to authenticated;
create policy "read own share access log" on public.share_access_log for select to authenticated using (user_id = auth.uid());
