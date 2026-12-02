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
    alias: {
      "#imports": resolve(import.meta.dirname, "tests/helpers/nuxt.ts"),
      "#components": resolve(import.meta.dirname, "tests/helpers/nuxt.ts"),
      "vue-router": resolveFromNuxt.resolve("vue-router"),
      "~~": resolve(import.meta.dirname, "."),
      "~": resolve(import.meta.dirname, "app"),
      "@": resolve(import.meta.dirname, "app"),
    },
  },
});
