import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "omarolmos-portfolio",
    compatibilityDate: "2026-12-30",
    workersDev: false,
    previewUrls: true,
    domains: ["www.omarolmos.com", "omarolmos.com"],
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
  },
});
