/** het logo staat in ../theme.json (ook voor de mails) */
import site from "../theme.json";

export default defineNuxtConfig({
  extends: ["@theater-tickets/client"],

  compatibilityDate: "2026-01-31",

  // Organization-specific overrides
  app: {
    head: {
      title: "Sempre Crescendo - Reserveren",
    },
  },

  runtimeConfig: {
    public: {
      client: "semprecrescendo",
      name: "Sempre Crescendo",
      // uit public/ (zie theme.json); te overschrijven met NUXT_PUBLIC_LOGO
      logo: site.logo,
    },
  },

  vite: {
    server: {
      allowedHosts: true,
    },
    hmr: {
      protocol: "wss",
      clientPort: 443,
      port: 24626,
      path: "hmr/",
    },
  },
});
