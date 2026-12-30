import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "omarolmos-portfolio",
    compatibilityDate: "2026-12-30",
    workersDev: true,
    previewUrls: true,
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    // Enable after staging passes on *.workers.dev and legacy GitHub Pages DNS records are removed:
    // domains: ["www.omarolmos.com", "omarolmos.com"],
  },
});
