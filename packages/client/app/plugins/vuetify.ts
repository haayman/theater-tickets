import { md3 } from "vuetify/blueprints";

/**
 * Vuetify wordt opgezet door vuetify-nuxt-module (zie nuxt.config.ts). Hier
 * alleen wat niet in de config kan: het md3-blueprint, en het thema en de
 * stijlen van de organisatie (runtimeConfig.public.client).
 *
 * Het themabestand exporteert `theme` (kleuren voor Vuetify) en eventueel
 * `fonts`: de url van een eigen lettertype (bv. Google Fonts) voor de site.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const {
    public: { client },
  } = useRuntimeConfig();

  const { theme, fonts } = await import(`~/assets/${client}.theme.ts`);
  if (fonts) {
    useHead({ link: [{ rel: "stylesheet", href: fonts }] });
  }

  nuxtApp.hook("vuetify:before-create", async ({ vuetifyOptions }) => {
    await import(`~/assets/scss/${client}.scss`);
    vuetifyOptions.blueprint = md3;
    vuetifyOptions.theme = theme;
  });
});
