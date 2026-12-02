# Sprint 1: Unique Patient Identity

Goal: a person can sign up with a verified phone and a unique, protected CNIC, and receive an IlajKhana ID.
Known limit: the CNIC is checked for format and uniqueness, not verified against NADRA (paid access, later upgrade).

| ID | Story | Acceptance criteria | Status |
|---|---|---|---|
| S1-1 | Sign up one step at a time | 5 steps, progress bar, back button, English and Urdu (RTL) | Done |
| S1-2 | Verify phone with a code | Expiry, attempt limits, 60 s resend wait, same answer whether or not the number exists | Dev provider only (code 123456). Real provider still to wire in `src/lib/otp.ts` |
| S1-3 | Save the ID so I can log in later | Profile saved, unique phone / CNIC hash / ID, ID clash retried, rollback on failure | Code done. Needs the Supabase keys (see README) |
| S1-4 | Protect my CNIC | HMAC + AES-GCM, masked everywhere, never returned to the browser | Done |
| S1-5 | Log in and out | Phone + code, signed HttpOnly session cookie, logout | Done (own cookie session, no server-side revocation yet) |
| S1-6 | See my ID and delete my account | `/me` shows ID, name, masked phone and CNIC. Delete removes everything and logs `account_deleted` | Done |
| S1-7 | Abuse limits | Per-IP and per-number limits on OTP and signup, audit log for failures | To do (Go gateway in Sprint 3; simple limits until then) |

## Test mode
`/demo` (development only) walks through the whole sequence with fake test data. Trial hints appear on the phone and code steps.

## Still to do in Sprint 1
1. Connect Supabase (README, "Supabase: your part").
2. Real OTP provider (SMS gateway or email fallback).
3. Rate limits and failure entries in the audit log.
4. Landing page FAQ and native-speaker review of the Urdu text.
