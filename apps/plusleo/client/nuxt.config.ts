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
      name: "PlusLeo",
      // public/logo.png; te overschrijven met NUXT_PUBLIC_LOGO
      logo: "/logo.png",
    },
  },
});
