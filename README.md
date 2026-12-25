# Printique

Printique | Online Printing Website

An online order site for a pickup-only print shop. Customers browse services, build an order, pay by GCash or cash on pickup, and track their order. The shop manages orders, payments, services and settings from the admin page.

It's a plain static site (HTML, CSS, JavaScript, no build step). All data and logins are in **Supabase**.

## Run it locally

```powershell
python -m http.server 5500 --bind 127.0.0.1
```

Then open http://127.0.0.1:5500. It connects to the live Supabase project, so changes you make there are real.

## Publishing (Cloudflare Workers)

The live site is a free **Cloudflare Workers** static site at https://printique.gragasinmilchaseiah.workers.dev (Cloudflare allows business sites on its free plan; GitHub Pages and Vercel's free plan don't). Every push to `main` republishes it.

Worker build settings (Workers & Pages → printique → Settings → Build):

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `mkdir -p dist && cp -r index.html css js assets _headers dist/` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

`wrangler.jsonc` tells the deploy to publish only `dist/`, so `supabase/`, `notes/` and the READMEs are never served. `_headers` adds security headers that the `<meta>` CSP can't set (for example, blocking other sites from framing the page).

When the address changes, also update Supabase → Authentication → URL Configuration and the `SITE_URL` function secret.

## Files

| Path | What's in it |
|---|---|
| `index.html` | Page shell, Content-Security-Policy, script tags |
| `js/app.js` | The whole app: views, admin panel, Supabase calls |
| `js/desk.js` | Desk theme behaviour: day-to-night light, and a preview panel that is hidden on the live site |
| `js/data.js` | Shared constants (order statuses) |
| `css/styles.css` | Styles |
| `assets/` | Logo |
| `_headers` | Extra security headers for Cloudflare |
| `wrangler.jsonc` | Cloudflare deploy config: publish only `dist/` |
| `supabase/` | Database setup: SQL to run in order, Edge Functions, and its own [README](supabase/README.md) |
| `notes/` | Dev notes (e.g. the security review). **Kept on `dev` only, don't merge into `main`.** |

## Backend (Supabase)

- Project URL and the public (publishable) key are in `js/app.js`. Both are meant to be public.
- **Security lives in the database**, not the browser: Row Level Security policies, and the `place_order`, `cancel_order` and `track_order` functions. Any change to tables or permissions should be a new numbered `.sql` file in `supabase/`.
- Never put the `service_role` / secret key in this repo.

Setup steps and the order to run the SQL files: [supabase/README.md](supabase/README.md).

## Upgrading supabase-js

`index.html` pins an exact version with an integrity (SRI) hash. To upgrade:

1. Change the version number in the script URL.
2. Replace the `integrity` value with the hash for `/dist/umd/supabase.js` from `https://data.jsdelivr.com/v1/packages/npm/@supabase/supabase-js@VERSION?structure=flat`, prefixed with `sha256-`.

If the hash doesn't match, the browser refuses to load the library and the site shows a connection error.

## Branches

- `dev`: day-to-day work.
- `main`: the live site. Merge from `dev` when a set of features is ready, leaving out `notes/`.
