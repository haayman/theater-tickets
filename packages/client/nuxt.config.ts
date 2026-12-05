import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

// tijdens ontwikkelen staan de instellingen in themes/<naam>/.env (THEME_DIR, zie de
// package.json in de root); in de container komen ze uit de omgeving
if (process.env.THEME_DIR) loadEnv({ path: resolve(process.env.THEME_DIR, ".env"), quiet: true });

process.env.title = "Frontend";

// paden binnen deze layer (~ wijst in een layer-config naar de app)
const layerDir = dirname(fileURLToPath(import.meta.url));

const config = defineNuxtConfig({
  compatibilityDate: "2026-01-31",
  ssr: false,
  app: {
    // pageTransition: { name: "page", mode: "out-in" },
    head: {
      // naam, favicon en eigen opmaak van de organisatie zet plugins/vuetify.ts
      title: "Reserveren",
      // de site is Nederlands (voorlezen, afbreken, datumvelden)
      htmlAttrs: { lang: "nl" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content: process.env.npm_package_description || "",
        },
      ],
      link: [
        // lettertype voor alle sites; een site kan in haar thema een eigen
        // lettertype meegeven (fonts, zie plugins/vuetify.ts)
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
        },
      ],
    },

    // pageTransition: { name: "page", mode: "out-in" },
  },
  runtimeConfig: {
    // server-only; runtime te overschrijven met NUXT_API_BASE_URL
    apiBaseUrl: `http://localhost:${process.env.API_PORT || 3000}`,
    public: {
      api: {
        base: "/api", // NUXT_PUBLIC_API_BASE
        routes: {
          auth: {
            login: "/auth/login",
          },
          profile: {
            index: "/auth/me",
          },
        },
      },
      // NUXT_PUBLIC_TERUGGAVE_TERMIJN
      teruggave_termijn: process.env.TERUGGAVE_TERMIJN,
    },
  },

  /*
   ** Nuxt.js modules
   */
  modules: ["@nuxt/eslint", "vuetify-nuxt-module"],

  css: ["@mdi/font/css/materialdesignicons.css", resolve(layerDir, "app/assets/scss/main.scss")],

  // Vuetify via de module; md3-blueprint en het thema van de organisatie zet
  // plugins/vuetify.ts (vuetify:before-create)
  vuetify: {
    vuetifyOptions: {
      locale: { locale: "nl", fallback: "en" },
      localeMessages: ["nl", "en"],
      icons: { defaultSet: "mdi" },
      // gedeelde vormgeving voor alle sites; kleuren komen uit het thema per site
      defaults: {
        VBtn: { class: "text-none" },
        VTextField: { variant: "outlined", density: "comfortable" },
        VTextarea: { variant: "outlined", density: "comfortable" },
        VSelect: { variant: "outlined", density: "comfortable" },
        VDateInput: { variant: "outlined", density: "comfortable" },
        VAlert: { variant: "tonal", rounded: "lg" },
        // aangevinkt in de hoofdkleur: "secondary" is bij Ja!Theater bijna gelijk aan de achtergrond
        VCheckbox: { color: "primary" },
        // vlakken met een rustige rand in plaats van een schaduw (zie main.scss)
        VCard: { variant: "flat", class: "tt-panel" },
      },
    },
  },

  vite: {
    server: {
      allowedHosts: true,
      // achter een https-proxy tijdens ontwikkelen: HMR_CLIENT_PORT=443 in themes/<naam>/.env
      ...(process.env.HMR_CLIENT_PORT && {
        hmr: { protocol: "wss", clientPort: Number(process.env.HMR_CLIENT_PORT), port: 24626, path: "hmr/" },
      }),
    },
    optimizeDeps: {
      include: ["vue", "vuetify"],
    },
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: ["legacy-js-api", "import", "if-function"],
        },
      },
    },
  },

  devtools: { enabled: true },

  /*
   ** Build configuration
   */
  build: {},
});

// console.log(config);
export default config;
