# IlajKhana (Sprint 1 starter)

Patient-owned health records. This starter contains the identity flow: phone OTP, CNIC protection, IlajKhana ID.

## Run
```bash
npm install
npm run dev
```
Open http://localhost:3000. In development no keys are needed: the app uses built-in development keys and an in-memory store (data resets on restart), and the OTP is always `123456`.

Real keys are required as soon as you connect Supabase or deploy. Put a different `openssl rand -hex 32` value into `CNIC_HMAC_KEY`, `CNIC_ENC_KEY` and `SESSION_SECRET` in `.env.local` (copy `.env.example`). With Supabase configured, or in production, the app refuses to start without them.

## Test mode
In development the home page shows a "Try the demo" link to `/demo`, a step-by-step test guide with fake test data and a checklist. `/signup?demo=1` fills the form and `/signup?preview=done` previews the success screen. In production the demo is hidden unless `NEXT_PUBLIC_DEMO_MODE=on`.

## Supabase: your part
All the code is already written. Without keys the app uses an in-memory store in development (data resets on restart) and refuses to start in production. To switch to the real database:
1. Create a Supabase project.
2. SQL Editor: run `supabase/migrations/0001_identity.sql`, then `0002_visits.sql`. Check that `profiles`, `audit_log` and `visits` exist, and that Storage has a private bucket called `prescriptions`.
3. Auth, Providers: make sure the **Phone** provider is enabled (the server creates users by phone). If signup fails with a phone-provider error, this is why.
4. Put `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`, then restart `npm run dev`.
5. Sign up, then check `profiles` in the Table Editor: you should see the hash, the encrypted value and the mask, never the CNIC.

## What works
Landing page, 5-step signup, visit records (add, list, view, edit, delete, prescription photo), login, `/me`, delete account, Supabase storage (once keys are set), English/Urdu toggle, server-side validation, CNIC HMAC + AES-GCM, IlajKhana ID with check character, generic errors, minimum response time.

## What is not built yet
Real OTP provider and rate limits. See `docs/sprint-1.md`.

Theme: edit the variables at the top of `src/app/globals.css`.
