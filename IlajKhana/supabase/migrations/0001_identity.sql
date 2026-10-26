-- Sprint 1: unique patient identity.
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  ilajkhana_id   text not null unique check (ilajkhana_id ~ '^(?:IK|MT)-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$'),
  phone          text not null unique check (phone ~ '^\+923\d{9}$'),
  cnic_hmac      text not null unique,   -- keyed hash, duplicate detection only
  cnic_encrypted text not null,          -- AES-256-GCM, never readable from the client
  cnic_mask      text not null,          -- *****-*******-3
  full_name      text not null,
  created_at     timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select (id, ilajkhana_id, phone, cnic_mask, full_name, created_at) on public.profiles to authenticated;
create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());
-- No insert, update or delete policies: writes go through the server with the service role only.

create table public.audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete set null,
  event      text not null,              -- signup, login, otp_failed, cnic_duplicate, account_deleted
  ip_hash    text,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
create policy "read own audit log" on public.audit_log for select to authenticated using (user_id = auth.uid());
