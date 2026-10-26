# IlajKhana (Sprint 1 starter)

Patient-owned health records. This starter contains the identity flow: phone OTP, CNIC protection, IlajKhana ID.

## Run
```bash
npm install
cp .env.example .env.local
# put a different `openssl rand -hex 32` value into CNIC_HMAC_KEY, CNIC_ENC_KEY and SESSION_SECRET
npm run dev
```
Open http://localhost:3000. For local trial use mobile number `0300-1234567` and OTP `123456` (the code is also printed in the terminal).

## What works
Landing page, 5-step signup, English/Urdu toggle, server-side validation, CNIC HMAC + AES-GCM, MediTrail ID with check character, generic errors, minimum response time.

## What is not built yet
Real OTP provider, database persistence (the dev store resets on restart), login, /me, delete account, rate limits. See `docs/sprint-1.md`.

Theme: edit the variables at the top of `src/app/globals.css`.
