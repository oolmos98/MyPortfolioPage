# Omar Olmos Portfolio

A static Astro 7 portfolio and engineering wiki with Pagefind search and hidden canvas mini-games (Flappy Pod), hosted on **Cloudflare Workers Static Assets** at `https://www.omarolmos.com`.

## Local development

Install dependencies and start the development server:

```bash
npm ci
npm run dev
```

The site is available at `http://localhost:4321` (use `npm run dev -- --host` or `npm run preview -- --host` to test on your phone over local Wi-Fi).

## Checks & Local Deploy

```bash
npm run format:check
npm run test
npm run build
npm run deploy:dry-run
npm run deploy
```

`npm run test` runs `astro check` with strict TypeScript checking. `npm run build` builds the static site into `dist/` and generates the Pagefind search index in `dist/pagefind/`.

## Deployment

- **Hosting:** Cloudflare Workers Static Assets (`omarolmos-portfolio`, configured in `cloudflare.config.ts` with `public/_headers`).
- **CI/CD:** `.github/workflows/cloudflare.yml` runs formatting, typechecks, build + Pagefind, and deploys PR Previews (`cf previews deploy ./dist`) on pull requests and production (`cf deploy ./dist`) on pushes to `main`.
- **Migration notes:** See [`docs/CLOUDFLARE_MIGRATION_PLAN.md`](./docs/CLOUDFLARE_MIGRATION_PLAN.md).

## Structure

- Portfolio homepage: `src/pages/index.astro`
- Wiki content collection & schema: `src/content.config.ts` and `src/content/wiki/`
- Dynamic wiki routes: `src/pages/wiki/index.astro` and `src/pages/wiki/[...slug].astro`
- Shared head & wiki layout: `src/components/BaseHead.astro`, `src/layouts/WikiLayout.astro`
- Components & hidden games: `src/components/` (`SkillsMatrix.astro`, `SearchModal.astro`, `FlappyPodModal.astro`, `TableOfContents.astro`, `BackToTop.astro`)
- Layered & modular styles: `src/styles/` (`tokens.css`, `base.css`, `home.css`, `wiki.css`, `global.css`) + scoped component `<style>` blocks
