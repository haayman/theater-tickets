export default defineNuxtConfig({
  extends: ["@theater-tickets/client"],

  compatibilityDate: "2026-01-31",

  // Organization-specific overrides
  app: {
    head: {
      title: "Ja!Theater - Reserveren",
    },
  },

  runtimeConfig: {
    public: {
      client: "jatheater",
      // public/logo.png; te overschrijven met NUXT_PUBLIC_LOGO
      logo: "/logo.png",
    },
  },
});
