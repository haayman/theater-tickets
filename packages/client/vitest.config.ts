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
      include: ["app/**/*.{ts,js,vue}", "server/**/*.ts"],
      // alleen declaraties en statische bestanden
      exclude: ["**/*.d.ts", "app/types/**", "app/models/index.ts", "app/assets/**"],
      reporter: ["text", "html", "json-summary"],
      // ondergrens; verhoog hem als de dekking stijgt
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
    server: { deps: { inline: ["vuetify"] } },
  },
  resolve: {
    alias: [
      { find: "#imports", replacement: resolve(import.meta.dirname, "tests/helpers/nuxt.ts") },
      { find: "#components", replacement: resolve(import.meta.dirname, "tests/helpers/nuxt.ts") },
      { find: "vue-router", replacement: resolveFromNuxt.resolve("vue-router") },
      // h3 (de server van Nuxt) voor tests van server/routes
      { find: /^h3$/, replacement: resolveFromNuxt.resolve("h3") },
      { find: "~~", replacement: resolve(import.meta.dirname, ".") },
      { find: "~", replacement: resolve(import.meta.dirname, "app") },
      { find: "@", replacement: resolve(import.meta.dirname, "app") },
    ],
  },
});
