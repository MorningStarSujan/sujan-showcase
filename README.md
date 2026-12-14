# Glass Showcase

A minimal, glass-style project showcase. Visitors see your projects; one admin (you) signs in at `/admin` with a single password to add, edit and delete projects by link. No accounts, no sign-up.

## Structure
- `public/` – the site (`index.html`, `admin.html`, CSS, JS)
- `api/` – Vercel serverless functions (`projects`, `login`)

## 1. Put it on GitHub
```bash
git init && git add . && git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

## 2. Deploy on Vercel
1. Vercel → **Add New → Project** → import the repo → **Deploy**.
2. **Settings → Environment Variables**, add:
   - `ADMIN_PASSWORD` – your admin password (use a long one)
   - `ADMIN_SECRET` – any long random string (optional but recommended)

## 3. Connect the database (stores your projects)
Vercel → your project → **Storage → Marketplace → Upstash (Redis)** → create a free database and connect it to the project. This adds `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`) automatically.
Then **Redeploy** so the new variables load.

## 4. Use it
Open `https://your-site.vercel.app/admin`, sign in, and add projects: title, type, link, description.

## Run locally
```bash
npm i -g vercel
cp .env.example .env.local   # fill in the values
vercel dev
```

## Customize
- Site name and headline: `public/index.html`
- Colors and glass look: variables at the top of `public/styles.css`
