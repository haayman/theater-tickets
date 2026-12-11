import { defineConfig, mergeConfig } from "vitest/config";
import client from "../client/vitest.config.ts";

/**
 * Zoals packages/client (Vuetify-stubs, nep-Nuxt, aliassen ~ en @ naar
 * packages/client/app): de componenten van deze laag gebruiken de modellen en
 * utils van de basis. De tests van de basis draaien daar, niet hier.
 */
export default mergeConfig(
  client,
  defineConfig({
    test: {
      coverage: {
        include: ["app/**/*.{ts,vue}"],
        exclude: ["app/app.config.ts"],
      },
    },
  }),
);
