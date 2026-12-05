import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

// Gedeelde waardes staan in apps/<app>/.env (één niveau boven api/ en client/)
loadEnv({ path: resolve(process.cwd(), "..", ".env"), quiet: true });

process.env.title = "Frontend";

// paden binnen deze layer (~ wijst in een layer-config naar de app)
const layerDir = dirname(fileURLToPath(import.meta.url));

const config = defineNuxtConfig({
  compatibilityDate: "2025-04-25",
  ssr: false,
  app: {
    // pageTransition: { name: "page", mode: "out-in" },
    head: {
      //      titleTemplate: "%s - " + process.env.APP_TITLE,
      title: process.env.APP_TITLE || "Theater tickets",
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
        // public/favicon.ico van de app
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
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
      client: process.env.APP_CLIENT,
      // naam van de organisatie, bv. de alt-tekst van het logo
      name: process.env.APP_NAME,
      logo: process.env.APP_LOGO,
      teruggave_termijn: process.env.TERUGGAVE_TERMIJN,
    },
  },

  /*
   ** Nuxt.js modules
   */
  modules: ["@nuxt/eslint", "vuetify-nuxt-module"],

  css: ["@mdi/font/css/materialdesignicons.css", resolve(layerDir, "app/assets/scss/main.scss")],

  // Vuetify via de module; md3-blueprint en het thema per organisatie zet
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
