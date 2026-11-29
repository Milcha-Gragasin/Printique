# Supabase setup for Printique

The website talks straight to Supabase. Run these steps once, in order. Each `.sql` file is pasted into **Supabase → SQL Editor** and run.

| Step | What | Where |
|---|---|---|
| 0 | `security-fixes.sql` (already applied 30 Nov 2026) | SQL Editor |
| 1 | `001_order_rules.sql`: GCash guard, pause switch and daily cap, remembered preferences, sign-up consent | SQL Editor |
| 2 | `002_storage.sql`: private buckets for print files and GCash receipts | SQL Editor |
| 3 | Gmail app password and email settings | Google account + Dashboard (below) |
| 4 | Deploy the `notify-ready` and `purge-files` Edge Functions | Supabase CLI (below) |
| 5 | `003_email_and_cleanup.sql`: Ready emails and the daily file cleanup | SQL Editor |
| 6 | `004_walkin_ids.sql`: walk-in order numbers (WI-xxxx) come from the database. **Run before deploying the matching `app.js`**, or walk-in saves get the placeholder id `WI-NEW` | SQL Editor |
| 7 | `005_function_grants.sql`: lets the Edge Functions (service_role) read and update the tables they use | SQL Editor |

Steps 1 and 2 are enough for the GCash rule, pausing orders, the daily limit, uploads and receipt photos. Steps 3–5 and 7 add email and file cleanup.

The website works before any of these steps are run. Features that need a missing step show an error when someone uses them.

---

## 3. Email from the shop's Gmail

There's no domain yet, so emails are sent from `milchaprinting@gmail.com` (about 500 a day max).

1. On that Google account, turn on **2-Step Verification** (myaccount.google.com → Security).
2. Then open **App passwords** (search for it in the account settings), create one called "Printique", and copy the 16-letter password. Google shows it only once.

**Ready-for-pickup emails:** add these in **Dashboard → Edge Functions → Secrets**:

| Name | Value |
|---|---|
| `GMAIL_USER` | `milchaprinting@gmail.com` |
| `GMAIL_APP_PASSWORD` | the app password |
| `SITE_URL` | the live website address, e.g. `https://printique.pages.dev` (adds the "Check your order status" link) |

When `GMAIL_APP_PASSWORD` is set, `notify-ready` sends through Gmail. Otherwise it uses Resend (`RESEND_API_KEY`, `MAIL_FROM`), which only reaches customers once you own a domain. Moving to your own domain later means: verify it in Resend, set `MAIL_FROM` to an address on it, and delete `GMAIL_APP_PASSWORD`.

**Forgot-password emails** (Supabase Auth):

- **Authentication → Emails → SMTP Settings**: turn on custom SMTP.
  - Host: `smtp.gmail.com`
  - Port: `465`
  - Username: `milchaprinting@gmail.com`
  - Password: the app password
  - Sender email: `milchaprinting@gmail.com`, sender name: `Printique`
- **Authentication → URL Configuration**:
  - Set **Site URL** to the live website address.
  - Add the same address to **Redirect URLs**, plus `http://127.0.0.1:5500` for local testing.
- **Authentication → Emails → Templates → Reset password**: adjust the wording if you like.
- On the website, go to **Admin → Settings → Online orders** and tick **Customers can reset their own password by email**.

## 4. Edge Functions

The CLI can't be installed with `npm i -g`; run it through `npx` from this repo's root folder:

```powershell
npx supabase@latest login
```
```powershell
npx supabase@latest link --project-ref edarmbfyexhppaqempkg
```

`HOOK_SECRET` (any long random string, the same as `printique_hook_secret` in Vault, step 5) goes in **Dashboard → Edge Functions → Secrets** with the step 3 secrets.

Deploy both functions. `--use-api` means Docker isn't needed. The database calls them with `HOOK_SECRET`, not a login token, which is why they use `--no-verify-jwt`:

```powershell
npx supabase@latest functions deploy notify-ready --no-verify-jwt --use-api
```
```powershell
npx supabase@latest functions deploy purge-files --no-verify-jwt --use-api
```

## 5. Turn on emails and cleanup

First store the two Vault secrets in the SQL Editor. They stay out of git:

```sql
select vault.create_secret('https://edarmbfyexhppaqempkg.supabase.co', 'printique_project_url');
select vault.create_secret('<same HOOK_SECRET as step 4>', 'printique_hook_secret');
```

Then run `003_email_and_cleanup.sql`.

## Checking it works

- **GCash guard:** in the browser console, as admin, try `sb.from('orders').update({status:'Printing'}).eq('id','<unverified GCash order>')`. It should fail with "Verify the GCash payment…".
- **Pause:** pause orders in Admin → Settings, then try to order as a customer. The form is disabled, and calling `place_order` directly is refused.
- **Uploads:** as customer B, `sb.storage.from('order-files').createSignedUrl('<customer A path>', 60)` must fail.
- **Ready email:** set an order to *Ready for pickup*, then check `select * from net._http_response order by created desc limit 5;` and the inbox. The function's reply says `"via":"gmail"` or `"via":"resend"`.
- **Cleanup:** `select public.printique_call('purge-files', '{}');` runs it now. It only removes files from orders done more than 14 days ago.
