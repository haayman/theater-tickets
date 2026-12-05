import { resolve } from "node:path";
import { createRequire } from "node:module";
import { configDefaults, defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

// vue-router via Nuxt laden, zodat tests dezelfde versie gebruiken als de app
const resolveFromNuxt = createRequire(createRequire(import.meta.url).resolve("nuxt/package.json"));

export default defineConfig({
  plugins: [
    vue(),
    {
      // Nuxt vervangt import.meta.client normaal; volg hier de testomgeving (node/jsdom)
      name: "test-nuxt-client-flag",
      transform(code, id) {
        if (!id.includes("/app/") || !code.includes("import.meta.client")) return;
        return code.replaceAll("import.meta.client", '(typeof window !== "undefined")');
      },
    },
    {
      // het thema per organisatie (plugins/vuetify.ts) pas tijdens de test opzoeken, via de alias
      // hieronder naar apps/<naam>/client/assets; anders zoekt Vite vooraf alleen in app/assets
      name: "test-theme-per-organisation",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/plugins/vuetify.ts")) return;
        return code.replace(/import\(`~\/assets\/([^`$]*)\$\{client\}([^`]*)`\)/g, 'import(/* @vite-ignore */ "~/assets/$1" + client + "$2")');
      },
    },
  ],
  test: {
    exclude: [...configDefaults.exclude],
    include: ["tests/**/*.test.ts"],
    environment: "node",
    globals: true,
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      include: ["app/**/*.{ts,js,vue}"],
      // alleen declaraties, statische bestanden en thema's (kleuren)
      exclude: ["**/*.d.ts", "app/types/**", "app/public/**", "app/models/index.ts", "app/assets/**"],
      reporter: ["text", "html", "json-summary"],
      // ondergrens; verhoog hem als de dekking stijgt
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
    server: { deps: { inline: ["vuetify"] } },
  },
  resolve: {
    alias: [
      // het thema van een organisatie staat in haar eigen app (apps/<naam>/client/assets),
      // net als in de echte app, waar ~ de map van die app is
      {
        find: /^~\/assets\/(scss\/)?(\w+)\.(theme\.ts|scss)$/,
        replacement: resolve(import.meta.dirname, "../../apps/$2/client/assets/$1$2.$3"),
      },
      { find: "#imports", replacement: resolve(import.meta.dirname, "tests/helpers/nuxt.ts") },
      { find: "#components", replacement: resolve(import.meta.dirname, "tests/helpers/nuxt.ts") },
      { find: "vue-router", replacement: resolveFromNuxt.resolve("vue-router") },
      { find: "~~", replacement: resolve(import.meta.dirname, ".") },
      { find: "~", replacement: resolve(import.meta.dirname, "app") },
      { find: "@", replacement: resolve(import.meta.dirname, "app") },
    ],
  },
});
