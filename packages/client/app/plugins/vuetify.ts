import { md3 } from "vuetify/blueprints";
import { NEUTRAL_THEME, themeUrl, vuetifyTheme, type SiteTheme } from "~/utils/siteTheme";
import { useSiteTheme } from "~/composables/useSiteTheme";

/**
 * Vuetify wordt opgezet door vuetify-nuxt-module (zie nuxt.config.ts). Hier
 * alleen wat niet in de config kan: het md3-blueprint en het thema van de
 * organisatie. Dat thema staat niet in de build, maar in de map THEME_DIR op de
 * server (themes/<naam>); de site haalt het bij het opstarten op.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const site = await $fetch<SiteTheme>(themeUrl("theme.json")).catch((error: unknown) => {
    console.error("thema niet gevonden, de site gebruikt de neutrale opmaak", error);
    return NEUTRAL_THEME;
  });
  useSiteTheme().value = site;

  useHead({
    title: `${site.name} - Reserveren`,
    link: [
      { rel: "icon", href: themeUrl("favicon.ico") },
      ...(site.fontUrl ? [{ rel: "stylesheet" as const, href: site.fontUrl }] : []),
      // eigen opmaak van de organisatie, na de gedeelde
      { rel: "stylesheet", href: themeUrl("site.css") },
    ],
  });

  nuxtApp.hook("vuetify:before-create", ({ vuetifyOptions }) => {
    vuetifyOptions.blueprint = md3;
    vuetifyOptions.theme = vuetifyTheme(site);
  });
});
