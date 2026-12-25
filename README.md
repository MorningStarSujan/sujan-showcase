# Sujan Showcase

A portfolio with an admin panel. Everything on the page is edited from `/admin`.
It runs entirely on free tiers: **Vercel** (hosting), **Upstash Redis** (database) and optionally **Resend** (email).

## Set up (about 10 minutes)

1. **Database.** Create a free database at <https://console.upstash.com>. Copy the REST URL and token.
2. **Email (recommended, free).** Create an account at <https://resend.com>, make an API key. Use the *same email address you signed up with* as `ADMIN_EMAIL`. (Without your own domain, Resend only delivers to that address, which is exactly what sign-in codes and reports need.)
3. **Environment variables.** Copy `.env.example` to `.env.local` for local work, and add the same variables in Vercel → Project → Settings → Environment Variables.
4. **Run locally:** `npm i -g vercel`, then `vercel dev`, then open <http://localhost:3000> and `/admin`.
5. **Deploy:** push to GitHub and import the repo in Vercel (or run `vercel --prod`).

**Contact form verification (required).** Visitors must verify a Gmail address with an emailed code before sending. Set `GMAIL_USER` and `GMAIL_APP_PASSWORD` (a free Google App Password). Without a sender configured, the form cannot send messages; the rest of the site still works.

## Sign-in and security
- First sign-in uses `ADMIN_ID` / `ADMIN_PASSWORD`. They are then moved into the database (password hashed with scrypt). Change them any time under **Admin → Security**.
- Sign-in = password → optional authenticator code. Backup codes are shown once when you turn 2FA on.
- Five wrong code tries cancel a code. Security log entries are deleted after 2 days. Eight wrong passwords from one address lock sign-in for 15 minutes.
- **Forgot password?** on the sign-in screen emails a reset code. If email is broken, delete the key `showcase:auth` in the Upstash data browser to fall back to `ADMIN_ID` / `ADMIN_PASSWORD`.
- You stay signed in on a device until you press **Sign out**.
- Changing the ID or password signs out every other session; **Sign out all devices** does the same on demand.

## What lives where
| Area | Files |
|---|---|
| API (10 functions, the free Vercel limit is 12) | `api/*.js`, helpers in `api/_lib.js` and `api/_m/` |
| Server-rendered pages (SEO, project pages, policies) | `api/seo.js`, `templates/*.html` |
| Public site | `public/*.js`, `public/styles.css` |
| Admin | `public/admin*.html/js` |
| Offline / PWA | `public/sw.js`, `/manifest.webmanifest` (generated), `public/icons/` |

## Good to know
- **Live updates.** Open pages check for edits every ~8 seconds and refresh themselves; the check is cached at the edge so it barely touches the database. Use **Live preview** in the admin to see unsaved changes.
- **Analytics** count only visitors who accepted cookies. No IP addresses are stored. Country and city come from Vercel's request headers; precise location is optional, off by default, and rounded to ~1 km.
- **Files** (images, résumé PDF) are stored in Redis, so images are resized in your browser first and PDFs are limited to 500 KB. Use a link for larger files.
- **Backups:** Admin → Backup & history. Every save keeps the previous version for undo (last 40).
- **Weekly report** is sent by a Vercel cron every Monday 03:00 UTC when `CRON_SECRET` and email are set. **Send report now** tests it.
- **Languages:** the interface is available in English, Hindi and Telugu. Text you write in the admin is shown as written.
- **Legal pages** are templates generated from what the site actually does. Review them, or paste your own in Admin → Legal pages. They are not legal advice.
- Content protection (no selecting, dragging or right-clicking images) is a deterrent only. It cannot stop screenshots or a determined copier.
