/** PlusLeo: de kleuren staan in apps/plusleo/theme.json (ook voor de mails) */
import site from "../../theme.json";

export const theme = {
  defaultTheme: "dark",
  themes: {
    light: { colors: { primary: site.colors.primary } },
    dark: { colors: site.colors },
  },
};
