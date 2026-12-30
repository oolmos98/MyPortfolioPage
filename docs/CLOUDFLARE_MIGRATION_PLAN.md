# Portfolio Migration Plan: GitHub Pages → Cloudflare Workers Static Assets

> **Goal:** Keep source code and CI quality gates in GitHub (`oolmos98/MyPortfolioPage`), migrate hosting of `https://www.omarolmos.com` from GitHub Pages to **Cloudflare Workers Static Assets** (free tier), add custom security headers + canonical apex redirects, enable PR preview builds, and unlock future Workers + KV/D1 features (such as a global leaderboard for hidden games like Flappy Pod).

---

## 1. Why Cloudflare Workers Static Assets (Not Legacy Pages)

Cloudflare's current platform recommendation for static and hybrid Astro sites is **Workers Static Assets** rather than legacy Cloudflare Pages:

- **Free tier & performance:** Unlimited static asset requests on Cloudflare's global edge, zero AWS/S3 management, and unified alongside your existing `omarolmos.com` Cloudflare DNS & Access setup (`ha`, `status`, `auth`).
- **Native static controls:** First-class support for `public/_headers` (CSP, HSTS, caching) and `public/_redirects` (canonical `omarolmos.com` → `www.omarolmos.com` 301).
- **Zero-friction upgrade path:** Right now the site is 100% static (`output: "static"`, zero Worker compute cost). Later, if you want a **Flappy Pod / Incident Arcade leaderboard** or contact endpoint, you simply add a small Worker entrypoint + KV/D1 binding in the same `wrangler.jsonc`—no re-platforming.

---

## 2. Automation Options (Source in GitHub → Deploy to Cloudflare)

| Approach | How It Works | Best For |
| :--- | :--- | :--- |
| **Option A: GitHub Actions + Wrangler *(Recommended)*** | Keep `.github/workflows/deploy.yml` running `format:check`, `astro check`, `astro build && pagefind`, then deploy via `cloudflare/wrangler-action@v3` on push to `main` (and preview uploads on PRs). | Single CI pipeline with strict quality gates before anything ships; matches your GitOps/CI philosophy. |
| **Option B: Cloudflare Workers Builds** | Connect `oolmos98/MyPortfolioPage` directly in the Cloudflare Dashboard (`Build command: npm run build`, `Deploy command: npx wrangler deploy`). Auto-creates PR Preview URLs (optionally protected by Cloudflare Access). | Zero GitHub secrets to rotate and built-in PR preview comments, while GitHub Actions runs lint/typecheck on PRs. |

*(Both options use the exact same `wrangler.jsonc`, `public/_headers`, and `public/_redirects` below.)*

---

## 3. Planned Repository Changes

### A. Add `wrangler.jsonc` at Repo Root

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "omarolmos-portfolio",
  "compatibility_date": "2026-12-30",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "404-page"
  },
  "observability": {
    "enabled": true,
    "traces": {
      "enabled": true
    }
  },
  "routes": [
    { "pattern": "www.omarolmos.com", "custom_domain": true },
    { "pattern": "omarolmos.com", "custom_domain": true }
  ]
}
```

> **Note:** No `main` field is needed while the site is purely static—Workers serves `./dist` directly as Static Assets and renders your custom `dist/404.html` on missing paths.

### B. Add Security & Cache Headers (`public/_headers`)

```text
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/pagefind/*
  Cache-Control: public, max-age=3600
```

*(Once live, we can tighten a `Content-Security-Policy` header after verifying Astro View Transitions, inline scripts, and Pagefind WASM/JS work cleanly under it.)*

### C. Add Canonical Redirect (`public/_redirects`)

Keep canonical URLs aligned with `site: "https://www.omarolmos.com"` in `astro.config.mjs`:

```text
https://omarolmos.com/* https://www.omarolmos.com/:splat 301
```

### D. Update `.github/workflows/deploy.yml` (Option A)

Replace the GitHub Pages upload/deploy steps with Cloudflare Wrangler deployment:

```yaml
name: Deploy Astro site to Cloudflare Workers

on:
  push:
    branches:
      - main
  pull_request:
    branches:
      - main
  workflow_dispatch:

concurrency:
  group: cloudflare-deploy-${{ github.ref }}
  cancel-in-progress: true

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Check out source
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Check formatting
        run: npm run format:check

      - name: Check Astro project
        run: npm run test

      - name: Build site & Pagefind index
        run: npm run build

      - name: Deploy production to Cloudflare Workers
        if: github.event_name != 'pull_request'
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: deploy

      - name: Upload preview version (PRs)
        if: github.event_name == 'pull_request'
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: versions upload --preview-alias pr-${{ github.event.pull_request.number }}
```

### E. GitHub Secrets Required (Option A)

Create a **scoped Cloudflare API Token** (Cloudflare Dashboard → My Profile → API Tokens → Create Custom Token):

- **Permissions:**
  - `Account` → `Workers Scripts` → `Edit`
  - `Account` → `Account Settings` → `Read`
  - `Zone` → `Workers Routes` → `Edit` *(scoped strictly to zone `omarolmos.com` for Custom Domains)*
- Add two secrets in GitHub repo Settings → Secrets and variables → Actions:
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`

### F. Clean Up GitHub Pages Artifacts

- Remove `public/CNAME` (only used by GitHub Pages).
- Add `wrangler` as a `devDependency` and add `"deploy": "npm run build && wrangler deploy"` to `package.json` for optional local testing (`npx wrangler dev`).

---

## 4. Zero-Downtime Cutover Runbook

1. **Stage on `*.workers.dev` first:**
   - Temporarily omit `routes` from `wrangler.jsonc` and run the first deploy.
   - Verify `https://omarolmos-portfolio.<your-subdomain>.workers.dev`:
     - Homepage renders + portrait loads cleanly.
     - All `/wiki/*` notes, TOC scroll-spy, and prev/next pager work.
     - `⌘K` Pagefind search loads `/pagefind/pagefind.js` and returns results.
     - `/nonexistent` renders the custom `404.html` with HTTP `404`.
     - **Flappy Pod** opens and plays smoothly.
     - Custom security headers appear in `curl -I`.
2. **Release domain from GitHub Pages:**
   - GitHub Repo → Settings → Pages → remove custom domain `www.omarolmos.com` and disable GitHub Pages deployment.
   - Remove `public/CNAME`.
3. **Clear old DNS records in Cloudflare:**
   - Cloudflare Dashboard → `omarolmos.com` → DNS → Records → remove legacy GitHub Pages `A` (`185.199.108–111.153`), `AAAA`, and `CNAME` (`oolmos98.github.io`) records for `@` and `www`.
4. **Attach Custom Domains via Wrangler:**
   - Restore `routes` in `wrangler.jsonc` and push to `main` (Cloudflare automatically binds `omarolmos.com` and `www.omarolmos.com` and issues edge TLS certs).
5. **Post-cutover verification:**
   - `curl -I https://www.omarolmos.com` → `200 OK` + security headers.
   - `curl -I https://omarolmos.com` → `301` → `https://www.omarolmos.com/`.
   - `curl -I https://www.omarolmos.com/does-not-exist` → `404` + custom 404 page.
   - Update the **Personal Site** row in `homelab-config/README.md` (`GitHub Pages` → `Cloudflare Workers`).
