import { md3 } from "vuetify/blueprints";

/**
 * Vuetify wordt opgezet door vuetify-nuxt-module (zie nuxt.config.ts). Hier
 * alleen wat niet in de config kan: het md3-blueprint, en het thema en de
 * stijlen van de organisatie (runtimeConfig.public.client).
 */
export default defineNuxtPlugin((nuxtApp) => {
  const {
    public: { client },
  } = useRuntimeConfig();

  nuxtApp.hook("vuetify:before-create", async ({ vuetifyOptions }) => {
    const { theme } = await import(`~/assets/${client}.theme.ts`);
    await import(`~/assets/scss/${client}.scss`);
    vuetifyOptions.blueprint = md3;
    vuetifyOptions.theme = theme;
  });
});
