import { vuetifyTheme } from "~/utils/siteTheme";

describe("Vuetify-thema uit theme.json", () => {
  const colors = { primary: "#ffb400", background: "#1e1e1e" };

  it("een lichte site krijgt een licht thema met de kleuren uit theme.json", () => {
    expect(vuetifyTheme({ name: "Licht", colors })).toMatchObject({
      defaultTheme: "light",
      themes: { light: { dark: false, colors } },
    });
  });

  it("een donkere site krijgt een donker thema met de kleuren uit theme.json", () => {
    expect(vuetifyTheme({ name: "Donker", dark: true, colors })).toMatchObject({
      defaultTheme: "dark",
      themes: { dark: { dark: true, colors } },
    });
  });

  // onderdelen die bewust het andere thema gebruiken, houden de huisstijlkleur
  it("het andere thema krijgt alleen de hoofdkleur", () => {
    const theme = vuetifyTheme({ name: "Donker", dark: true, colors });
    expect(theme.themes.light).toEqual({ colors: { primary: "#ffb400" } });
  });

  it("variabelen gaan alleen mee als het thema ze heeft", () => {
    expect(vuetifyTheme({ name: "Licht", colors }).themes.light).not.toHaveProperty("variables");
    expect(vuetifyTheme({ name: "Licht", colors, variables: { "high-emphasis-opacity": 1 } }).themes.light).toMatchObject({
      variables: { "high-emphasis-opacity": 1 },
    });
  });
});
