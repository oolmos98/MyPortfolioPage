# Omar Olmos Portfolio

A static Astro portfolio and engineering wiki with Pagefind search and hidden canvas mini-games (Flappy Pod).

## Local development

Install dependencies and start the development server:

```bash
npm ci
npm run dev
```

The site is available at `http://localhost:4321`.

## Checks

```bash
npm run format:check
npm run test
npm run build
```

`npm run test` runs `astro check` with strict TypeScript checking. `npm run build` builds the static site into `dist/` and generates the Pagefind search index in `dist/pagefind/`.

## Deployment

The workflow in `.github/workflows/deploy.yml` currently deploys automatically to GitHub Pages after pushes to `main` (custom domain `www.omarolmos.com` preserved via `public/CNAME`).

A planned migration to **Cloudflare Workers Static Assets** (keeping source and CI gates in GitHub) is documented in [`docs/CLOUDFLARE_MIGRATION_PLAN.md`](./docs/CLOUDFLARE_MIGRATION_PLAN.md).

## Structure

- Portfolio homepage: `src/pages/index.astro`
- Wiki content collection & schema: `src/content.config.ts` and `src/content/wiki/`
- Dynamic wiki routes: `src/pages/wiki/index.astro` and `src/pages/wiki/[...slug].astro`
- Shared wiki layout: `src/layouts/WikiLayout.astro`
- Components & hidden games: `src/components/` (`SkillsMatrix.astro`, `SearchModal.astro`, `FlappyPodModal.astro`, `TableOfContents.astro`, `BackToTop.astro`)
- Layered & modular styles: `src/styles/` (`tokens.css`, `base.css`, `home.css`, `wiki.css`, `global.css`) + scoped component `<style>` blocks
