/** naam en logo staan in ../theme.json (ook voor de mails) */
import site from "../theme.json";

export default defineNuxtConfig({
  extends: ["@theater-tickets/client"],

  compatibilityDate: "2026-01-31",

  // Organization-specific overrides
  app: {
    head: {
      title: "PlusLeo - Reserveren",
    },
  },

  runtimeConfig: {
    public: {
      client: "plusleo",
      name: site.name,
      // uit public/ (zie theme.json); te overschrijven met NUXT_PUBLIC_LOGO
      logo: site.logo,
    },
  },
});
