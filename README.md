# Omar Olmos Portfolio

A single-page Astro 7 Bento portfolio hosted on **Cloudflare Workers Static Assets** at `https://www.omarolmos.com`, featuring Light / On-Call Dark mode, an interactive Tool Belt, a `⌘K` Command Palette, and a lazy-loaded 3-game **Incident Arcade** (`Flappy Pod`, `Node Packer`, `Pod Sweeper`).

## Local development

```bash
npm ci
npm run dev
```

Available at `http://localhost:4321` (use `npm run dev -- --host` or `npm run preview -- --host` to test on your phone over local Wi-Fi).

## Checks & Deploy

```bash
npm run format:check
npm run test
npm run build
npm run deploy:dry-run
npm run deploy
```

## Structure

- Homepage & 404: `src/pages/index.astro`, `src/pages/404.astro`
- Shared head & theme bootstrap: `src/components/BaseHead.astro`
- Bento components: `src/components/SkillsMatrix.astro`, `src/components/CommandPalette.astro`, `src/components/IncidentArcadeModal.astro`, `src/components/BackToTop.astro`
- Lazy-loaded Incident Arcade games: `src/games/` (`flappy-pod.ts`, `node-packer.ts`, `pod-sweeper.ts`)
- Layered design tokens & layout CSS: `src/styles/` (`tokens.css`, `base.css`, `bento.css`, `global.css`)
- Cloudflare Workers config & edge rules: `cloudflare.config.ts`, `public/_headers`, `public/_redirects`, `.github/workflows/cloudflare.yml`
