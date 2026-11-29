# Supabase setup for Printique

The website talks straight to Supabase. Run these steps once, in order. Each `.sql` file is pasted into **Supabase → SQL Editor** and run.

| Step | What | Where |
|---|---|---|
| 0 | `security-fixes.sql` (already applied 30 Nov 2026) | SQL Editor |
| 1 | `001_order_rules.sql`: GCash guard, pause switch and daily cap, remembered preferences, sign-up consent | SQL Editor |
| 2 | `002_storage.sql`: private buckets for print files and GCash receipts | SQL Editor |
| 3 | Resend account and email settings | Resend + Dashboard (below) |
| 4 | Deploy the `notify-ready` and `purge-files` Edge Functions | Supabase CLI (below) |
| 5 | `003_email_and_cleanup.sql`: Ready emails and the daily file cleanup | SQL Editor |
| 6 | `004_walkin_ids.sql`: walk-in order numbers (WI-xxxx) come from the database. **Run before deploying the matching `app.js`**, or walk-in saves get the placeholder id `WI-NEW` | SQL Editor |

| 7 | `005_function_grants.sql`: lets the Edge Functions (service_role) read and update the tables they use | SQL Editor |

Steps 1 and 2 are enough for the GCash rule, pausing orders, the daily limit, uploads and receipt photos. Steps 3–5 add email.

The website works before any of these steps are run. Features that need a missing step show an error when someone uses them.

---

## 3. Email with Resend

1. Create a free account at resend.com.
2. Add the shop's domain under **Domains** and add the DNS records it shows.
   - Without a domain, Resend only delivers to your own account email. That's fine for testing.
3. Create an API key with **Sending access**.

**Forgot-password emails** (Supabase Auth):

- **Authentication → Emails → SMTP Settings**: turn on custom SMTP.
  - Host: `smtp.resend.com`
  - Port: `465`
  - Username: `resend`
  - Password: the API key
  - Sender: e.g. `orders@your-domain`
- **Authentication → URL Configuration**:
  - Set **Site URL** to the live website address.
  - Add the same address to **Redirect URLs**, plus `http://127.0.0.1:5500` for local testing.
- **Authentication → Emails → Templates → Reset password**: adjust the wording if you like.
- On the website, go to **Admin → Settings → Online orders** and tick **Customers can reset their own password by email**.

## 4. Edge Functions

Install the Supabase CLI (`npm i -g supabase`). Then, from this repo's root folder:

```powershell
supabase login
```
```powershell
supabase link --project-ref edarmbfyexhppaqempkg
```

If the CLI says the project isn't set up, run `supabase init` once. It only adds `supabase/config.toml` and leaves these files alone.

Set the secrets. `HOOK_SECRET` is any long random string; keep it for step 5:

```powershell
supabase secrets set HOOK_SECRET=<long-random-string> RESEND_API_KEY=<resend-key> MAIL_FROM="Printique <orders@your-domain>" SITE_URL=https://your-site
```

Deploy both functions. The database calls them with `HOOK_SECRET`, not a login token, which is why they use `--no-verify-jwt`:

```powershell
supabase functions deploy notify-ready --no-verify-jwt
```
```powershell
supabase functions deploy purge-files --no-verify-jwt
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
- **Ready email:** set an order to *Ready for pickup*, then check `select * from net._http_response order by created desc limit 5;` and the Resend dashboard.
- **Cleanup:** `select public.printique_call('purge-files', '{}');` runs it now. It only removes files from orders done more than 14 days ago.
