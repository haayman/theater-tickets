/** Sempre Crescendo: de kleuren staan in apps/semprecrescendo/theme.json (ook voor de mails) */
import site from "../../theme.json";

export const theme = {
  defaultTheme: "light",
  themes: {
    light: {
      colors: site.colors,
      // Vuetify maakt tekst standaard iets doorzichtig (0,87); samen met onze
      // gedempte tekst (opacity 0,7) werd het grijs te licht op wit
      variables: {
        "high-emphasis-opacity": 1,
        "medium-emphasis-opacity": 0.7,
      },
    },
  },
};
