/**
 * Sempre Crescendo, naar de huisstijl van semprecrescendo-diepenveen.nl:
 * diepblauw met koper, op een lichte blauwgrijze achtergrond.
 */
export const theme = {
  defaultTheme: "light",
  themes: {
    light: {
      colors: {
        // diep-blauw
        primary: "#2c4069",
        // diep-koper
        secondary: "#8c6626",
        background: "#eef1f5",
        surface: "#ffffff",
        "on-background": "#1e2c48",
        "on-surface": "#1e2c48",
        // donker oranje (bv. "5 vrije plaatsen"): leesbaar op wit (5:1)
        warning: "#b45309",
      },
      // Vuetify maakt tekst standaard iets doorzichtig (0,87); samen met onze
      // gedempte tekst (opacity 0,7) werd het grijs te licht op wit
      variables: {
        "high-emphasis-opacity": 1,
        "medium-emphasis-opacity": 0.7,
      },
    },
  },
};
