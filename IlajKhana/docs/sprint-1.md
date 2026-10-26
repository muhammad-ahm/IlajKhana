# Sprint 1: Unique Patient Identity

Goal: a person can sign up with a verified phone and a unique, protected CNIC, and receive an IlajKhana ID.
Known limit: the CNIC is checked for format and uniqueness, not verified against NADRA (paid access, later upgrade).

| ID | Story | Acceptance criteria | Status |
|---|---|---|---|
| S1-1 | As a patient, I want to sign up one step at a time so it is easy | 5 steps with progress bar, back button on every step, English and Urdu (RTL) | Screens done |
| S1-2 | As a patient, I want to verify my phone with a code | Code expires in 5 min, max 5 attempts, 60 s resend wait, same response whether or not number exists | Dev provider only. Wire a real provider |
| S1-3 | As a patient, I want my ID saved so I can log in later | Insert into `public.profiles`, unique phone / CNIC hash / ID (retry on ID clash), Supabase session replaces the signed token | To do (replace dev memory store) |
| S1-4 | As a patient, I want my CNIC protected | HMAC + AES-GCM, masked everywhere, never returned to browser | Done in `crypto.ts` |
| S1-5 | As a patient, I want to log in and out | Phone + code, session expiry, logout | To do (`/login` page is linked but not built) |
| S1-6 | As a patient, I want to see my ID and delete my account | `/me` shows ID, name, masked CNIC. Delete removes profile and auth user, logs `account_deleted` | To do |
| S1-7 | As the team, we want abuse limits | Per-IP and per-number rate limits on OTP and signup, audit log entries for failures | To do (Go gateway in Sprint 3; use simple limits until then) |

## Next tasks for Cursor, in order
1. S1-3: create Supabase project, run `supabase/migrations/0001_identity.sql`, replace the dev store in `src/app/actions.ts`.
2. S1-2: add a real OTP provider in `src/lib/otp.ts`.
3. S1-5 and S1-6: `/login`, `/me`, settings with delete account.
4. Landing page FAQ (security questions) and Urdu text review.
