/** Ja!Theater: de kleuren staan in apps/jatheater/theme.json (ook voor de mails) */
import site from "../../theme.json";

export const theme = {
  defaultTheme: "dark",
  themes: {
    dark: { colors: site.colors },
  },
};

/** het lettertype van jatheater.nl */
export const fonts = "https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@400;600;800&display=swap";
