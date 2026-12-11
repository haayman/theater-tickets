/**
 * De site voor de oliebollenactie: packages/client, met een eigen
 * bestelformulier en eigen teksten (Nuxt-laag: een bestand met dezelfde naam
 * vervangt dat van packages/client).
 */
export default defineNuxtConfig({
  extends: ["../client"],

  // Bij het bouwen lost Nuxt ~ in de bestanden van packages/client zelf op naar
  // packages/client/app. Voor TypeScript wijst ~ alleen naar deze laag: laat
  // het eerst hier zoeken, dan in packages/client.
  hooks: {
    "prepare:types"({ tsConfig }) {
      const paths = (tsConfig.compilerOptions ??= {}).paths ?? {};
      for (const alias of ["~/*", "@/*"]) paths[alias] = [...(paths[alias] ?? []), "../../client/app/*"];
      tsConfig.compilerOptions.paths = paths;
    },
  },
});
