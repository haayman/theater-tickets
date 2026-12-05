import { NEUTRAL_THEME, type SiteTheme } from "~/utils/siteTheme";

/** het thema van de organisatie; plugins/vuetify.ts vult het bij het opstarten */
export const useSiteTheme = () => useState<SiteTheme>("site-theme", () => NEUTRAL_THEME);
