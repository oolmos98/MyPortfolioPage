# Portfolio Migration Plan: GitHub Pages → Cloudflare Workers Static Assets

> **Goal:** Keep source code and CI quality gates in GitHub (`oolmos98/MyPortfolioPage`), migrate hosting of `https://www.omarolmos.com` from GitHub Pages to **Cloudflare Workers Static Assets** (free tier) using the official Cloudflare CLI (`cf`) and typed `cloudflare.config.ts`, stage and verify on `*.workers.dev` first, then perform a zero-downtime DNS cutover.

---

## 1. Architecture Summary

- **Runtime / Hosting:** Cloudflare Workers Static Assets (`omarolmos-portfolio`), 100% static (`output: "static"`, zero Worker compute cost today, easy path to add a Worker entrypoint + KV/D1 for a Flappy Pod / Incident Arcade leaderboard later).
- **Config:** Typed [`cloudflare.config.ts`](../cloudflare.config.ts) with `cf` v1.4+ (`notFoundHandling: "404-page"`, `workersDev: true`, `previewUrls: true`, `observability.enabled` + `traces.enabled`).
- **Edge Rules:**
  - [`public/_headers`](../public/_headers) — security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and immutable cache headers for `/_astro/*`.
  - **Apex → `www` Redirect:** Configured via a Cloudflare Zone Redirect Rule (`omarolmos.com/*` → `https://www.omarolmos.com/*` 301) at cutover (Workers Static Assets `_redirects` supports relative paths only).
- **CI/CD:** [`.github/workflows/cloudflare.yml`](../.github/workflows/cloudflare.yml) runs `format:check`, `astro check`, `npm run build` (`astro build && pagefind`), `cf deploy ./dist --dry-run`, deploys PR Previews (`cf previews deploy ./dist --preview-name pr-<N>`), and deploys production on `main` (`cf deploy ./dist`).

> **Preview URL visibility:** Workers Preview URLs are public unless protected by Cloudflare Access.

---

## 2. GitHub Secrets Setup (One-Time)

Create a least-privilege **Cloudflare API Token** in the Cloudflare Dashboard (**My Profile → API Tokens → Create Custom Token**):

- **Permissions:**
  - `Account` → `Workers Scripts` → `Edit`
  - `Account` → `Account Settings` → `Read`
  - `Zone` → `Workers Routes` → `Edit` *(scoped to zone `omarolmos.com` for Custom Domains)*
  - `Zone` → `DNS` → `Edit` *(scoped to zone `omarolmos.com` so Custom Domains can bind automatically)*
- **Account Resources:** Include → `Oolmos98@gmail.com's Account`
- **Zone Resources:** Include → Specific zone → `omarolmos.com`

Store two secrets in GitHub (**Repo Settings → Secrets and variables → Actions**):

- `CLOUDFLARE_ACCOUNT_ID`: `0679bf487b437e21997a65344534cef8`
- `CLOUDFLARE_API_TOKEN`: *(token value from above)*

---

## 3. Staged Zero-Downtime Cutover Runbook

### Phase 1 — Stage on `*.workers.dev` (Current Branch: `feat/cloudflare-workers`)
1. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` to GitHub repository secrets.
2. Push branch and open a Pull Request → GitHub Actions builds, runs `--dry-run`, and publishes a PR Preview URL on `*.workers.dev` (GitHub Pages stays live and untouched).
3. Verify the staged `*.workers.dev` site:
   - Homepage, responsive portrait, and preloaded DM Sans / DM Mono fonts render cleanly.
   - All `/wiki/*` notes, TOC scroll-spy, and prev/next pager work.
   - `⌘K` Pagefind search loads `/pagefind/pagefind.js` and returns results.
   - `/does-not-exist` returns HTTP `404` with the custom 404 page.
   - **Flappy Pod** opens and plays smoothly.
   - Custom security headers appear in `curl -I`.

### Phase 2 — Cut Over `omarolmos.com` & `www.omarolmos.com`
1. In GitHub Repo Settings → Pages: remove custom domain `www.omarolmos.com` and disable GitHub Pages.
2. Delete legacy `.github/workflows/deploy.yml` and `public/CNAME`.
3. In Cloudflare DNS (`omarolmos.com`), remove only the legacy GitHub Pages records (leave `ha`, `auth`, `status` tunnels and iCloud Mail records untouched):
   - 4 `A` records (`185.199.108-111.153`) on `omarolmos.com`
   - 4 `AAAA` records (`2606:50c0:8000-8003::153`) on `omarolmos.com`
   - 1 `CNAME` record (`www.omarolmos.com → oolmos98.github.io`)
4. Uncomment `domains: ["www.omarolmos.com", "omarolmos.com"]` in `cloudflare.config.ts` and merge to `main`.
5. Verify live site:
   - `curl -I https://www.omarolmos.com` → `200 OK` + security headers.
   - `curl -I https://omarolmos.com` → `301` → `https://www.omarolmos.com/`.
   - `curl -I https://www.omarolmos.com/does-not-exist` → `404` + custom 404 page.
6. Update the **Personal Site** row in `homelab-config/README.md` (`GitHub Pages` → `Cloudflare Workers`).
