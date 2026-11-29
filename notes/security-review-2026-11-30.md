# Security review — 30 Nov 2026

> Dev-only notes. This `notes/` folder stays on the `dev` branch and should not be merged into `main`.

## Summary
The website talks directly to Supabase, so the real security lives in the database rules (Row Level Security), not in the browser code. We reviewed both. The database was already well protected; we fixed a few issues in the website code and tightened the database.

## Website changes (this commit)

| File | Change | Why |
|---|---|---|
| `js/app.js` | Escaped order IDs and statuses everywhere they're shown; quantities/copies are forced to numbers | Prevents a malicious value in an order from running script in the admin's browser (stored XSS) |
| `js/app.js` | Password minimum raised from 6 to 8 characters | Matches the Supabase Auth setting |
| `js/data.js` | Removed the unused demo data (`SEED`), keeping only the `STATUS` list | The file contained demo logins and passwords (`admin123`, `demo123`) in plain text in a public repo |
| `index.html` | Supabase library pinned to `2.119.2` with an SRI integrity hash | Previously loaded "latest v2" from a CDN with no tamper check |
| `index.html` | Added a Content-Security-Policy and a referrer policy | Extra protection: only our site, jsDelivr, Google Fonts and our Supabase project are allowed |
| `supabase/security-fixes.sql` | New file: a record of the database changes below | Database changes are now version-controlled |

**Upgrading supabase-js later:** change the version in `index.html` and replace the `integrity` hash with the one for `/dist/umd/supabase.js` from `https://data.jsdelivr.com/v1/packages/npm/@supabase/supabase-js@VERSION?structure=flat`. If the hash is wrong, the library won't load.

## Database changes (already applied in Supabase)
Applied with `supabase/security-fixes.sql`:
1. Revoked `TRUNCATE`, `TRIGGER`, `REFERENCES` from `anon` and `authenticated` on all public tables.
2. Fixed **Add walk-in order**. It was broken because no one could insert orders. Admins can now insert; customers still can only use `place_order`.
3. `place_order` now allows at most 10 file names (200 characters each) and at most 10 orders per account per hour.

## Supabase dashboard changes (done manually)
- Deleted the leftover demo account `admin@printique.ph`. It was a customer account that had never logged in, but its password was public in the git history.
- Turned on **Secure password change**.
- Confirmed: minimum password length 8, email confirmation on.

## Verified as already secure (no change needed)
- RLS is on for all tables: `orders`, `profiles`, `services`, `settings`, `track_attempts`.
- Customers can only update their own `name` and `phone`, never `role` or `email`.
- New accounts default to `role = 'customer'`; the signup trigger ignores any role sent from the browser.
- Customers see only their own orders and profile; only admins see everyone's.
- Only admins can change orders, services or settings (including the GCash number).
- `place_order` recalculates every price on the server and ignores totals from the browser.
- `cancel_order` only cancels your own orders while they're still Pending.
- `track_order` needs the order number plus the matching phone or email, and locks out after 5 wrong tries.
- Only admin: `gragasinmilchaseiah@gmail.com`.

## Known minor issues (not fixed)
- `track_order` reads the caller's IP from `x-forwarded-for`, which a caller can fake, so the per-IP limit can be bypassed. The per-order limit (5 tries / 15 min) still holds.
- A stranger can make 5 wrong guesses to lock an order's public tracking for 15 minutes. The logged-in owner is not affected.
- Password reset is manual (customer contacts the shop). That can be social-engineered, so verify the person before resetting. Turn on email reset once SMTP and the redirect URL are configured (`EMAIL_RESET` in `app.js`).
- Leaked-password protection requires a paid Supabase plan.
- The demo passwords remain visible in old git history. The account is deleted, so this no longer matters.

## Suggestions
- Remove the "Frontend prototype" footer text before going live.
- Consider splitting `js/app.js` into smaller files.
- Generate walk-in order IDs in the database (sequence or RPC) instead of in the browser.
