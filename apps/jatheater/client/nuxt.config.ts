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
      name: "Ja!Theater",
      // het logo in kleur, uit public/; te overschrijven met NUXT_PUBLIC_LOGO
      logo: "/jatheater_logo_kleur.png",
    },
  },
});
