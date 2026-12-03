-- Backend hardening: OTP challenges, rate limits, revocable sessions, and auto-reminder flag. Run after 0004_patient_records.sql.

create table public.otp_challenges (
  phone      text primary key check (phone ~ '^\+923\d{9}$'),
  code_hmac  text not null,
  attempts   integer not null default 0,
  expires_at timestamptz not null,
  sent_at    timestamptz not null default now()
);
alter table public.otp_challenges enable row level security;
revoke all on public.otp_challenges from anon, authenticated;

create table public.rate_limits (
  bucket_key text primary key,
  hits       integer not null default 1,
  reset_at   timestamptz not null
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
as $$
declare
  v_now timestamptz := now();
  v_hits integer;
begin
  insert into public.rate_limits (bucket_key, hits, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (bucket_key) do update
    set hits = case
      when public.rate_limits.reset_at <= v_now then 1
      else public.rate_limits.hits + 1
    end,
    reset_at = case
      when public.rate_limits.reset_at <= v_now then v_now + make_interval(secs => p_window_seconds)
      else public.rate_limits.reset_at
    end
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;

create table public.user_sessions (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index user_sessions_user_idx on public.user_sessions (user_id, revoked_at);
alter table public.user_sessions enable row level security;
revoke all on public.user_sessions from anon, authenticated;
grant select on public.user_sessions to authenticated;
create policy "read own sessions" on public.user_sessions for select to authenticated using (user_id = auth.uid());

alter table public.reminders
  add column if not exists auto_generated boolean not null default false;
create index if not exists reminders_visit_auto_idx on public.reminders (user_id, visit_id, auto_generated);
