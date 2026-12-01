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
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content: process.env.npm_package_description || "",
        },
      ],
      link: [
        { rel: "icon", type: "image/x-icon", href: process.env.APP_FAVICON || "/favicon.ico" },
        {
          // TODO: uit .env ofzo halen
          rel: "stylesheet",
          type: "text/css",
          href: "//fonts.googleapis.com/css?family=Open+Sans%3A400italic%2C400%2C600italic%2C600%2C700italic%2C700&ver=1.0.0",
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
