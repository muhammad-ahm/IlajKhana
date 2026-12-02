# Sprint 2: Visit Records

Goal: a signed-in patient can save every clinic visit (date, clinic, doctor, notes and one prescription photo) and find it again.
Scope choices: quick form, one photo per visit, upload cleaning in TypeScript first (Rust service later).

| ID | Story | Acceptance criteria | Status |
|---|---|---|---|
| S2-1 | Add a visit | Date (not in the future), clinic, doctor, optional notes. Short names are refused. | Done |
| S2-2 | Attach a prescription photo | JPG or PNG only, shrunk in the browser, checked and re-encoded on the server, GPS and other hidden data removed, stored privately | Done |
| S2-3 | See my visits | List newest first with thumbnails. Friendly empty state. | Done |
| S2-4 | Open a visit | All fields and the photo (tap to zoom) | Done |
| S2-5 | Edit a visit | Change fields, replace or remove the photo, old files are deleted | Done |
| S2-6 | Delete a visit | Confirmation step, row and files removed | Done |
| S2-7 | Nobody else can see my visits | Every query is filtered by the signed-in user. Other users get "not found". | Done and tested |

## Rules
- Photos: 4 MB upload limit (Vercel caps request bodies near 4.5 MB), 1600 px main image, 320 px thumbnail, private bucket, short-lived links (10 to 15 minutes).
- Image limits: decompression bombs blocked (40 megapixels), only JPEG and PNG accepted, type read from the file bytes.
- 200 visits per user.
- The browser never receives the user id or the storage path.

## Tests run
- Photo cleaning: EXIF and GPS removed, camera rotation applied, PNG transparency flattened, text, HTML, WebP, GIF, truncated JPEG, over-size file and pixel bomb all refused.
- Database logic (fake Supabase): create, list, get, edit, replace and remove photo, delete, ownership by a second user, cleanup after failed upload or save, visit limit.
- Browser, two users: add visit with an 8.5 MB photo, list order, edit, remove photo, validation, fake image refused, logout, second user cannot open or edit the first user's visit (404), signed-out visitors go to login, delete, Urdu right-to-left.
Not tested: a real Supabase project, real phones.

## Before this runs on the real database
1. Run `supabase/migrations/0002_visits.sql` in the Supabase SQL Editor.
2. Storage: check that a private bucket named `prescriptions` exists.
3. Sign up, add a visit with a photo, then look at Storage: the file path starts with your user id and the bucket is private.

## Next sprint (3): timeline
Search and filters, test report uploads, a fuller history view.
