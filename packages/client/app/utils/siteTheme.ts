/**
 * Het thema van de organisatie: themes/<naam>/theme.json. De site haalt het bij
 * het opstarten op via /theme/theme.json; de bestanden in public/ van het thema
 * staan onder /theme/ (zie server/routes/theme).
 */
export interface SiteTheme {
  name: string;
  /** bestand in public/ van het thema */
  logo?: string;
  dark?: boolean;
  /** lettertype voor de mails; de site zet het lettertype in site.css */
  font?: string;
  /** stylesheet van een eigen lettertype, bv. Google Fonts */
  fontUrl?: string;
  /** Vuetify-kleuren: primary, background, … en eigen namen (heading, muted, …) */
  colors: Record<string, string>;
  /** Vuetify-variabelen, bv. high-emphasis-opacity */
  variables?: Record<string, string | number>;
}

/** zonder (leesbaar) thema: neutraal, met de standaardkleuren van Vuetify */
export const NEUTRAL_THEME: SiteTheme = { name: "Theater tickets", colors: {} };

/** pad van een bestand uit public/ van het thema */
export const themeUrl = (file: string) => `/theme/${file}`;

/**
 * Vuetify-thema uit theme.json. Het andere thema (licht bij een donkere site en
 * andersom) krijgt dezelfde hoofdkleur, voor onderdelen die bewust het andere
 * thema gebruiken.
 */
export function vuetifyTheme(site: SiteTheme) {
  const main = site.dark ? "dark" : "light";
  const other = site.dark ? "light" : "dark";
  return {
    defaultTheme: main,
    themes: {
      [main]: { dark: !!site.dark, colors: site.colors, ...(site.variables && { variables: site.variables }) },
      [other]: { colors: site.colors.primary ? { primary: site.colors.primary } : {} },
    },
  };
}
