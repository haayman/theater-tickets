/**
 * De kleuren van de mails komen uit het thema van de organisatie
 * (apps/<naam>/theme.json, gedeeld met de site; zie css/theme.css).
 * In de tests is er geen thema-bestand; het thema gaat hier als parameter mee.
 */
import { Mailer } from "../src/mail/mailer.js";
import { findTemplate } from "../src/mail/reservering-mail.js";

/** een donker thema met oranje links en knoppen */
const theme = {
  dark: true,
  font: "Inter, Arial, sans-serif",
  colors: {
    background: "#222222",
    surface: "#2b2b2b",
    "on-background": "#cccccc",
    "on-surface": "#cccccc",
    primary: "#f47e2c",
    heading: "#e2e2e2",
    muted: "#999999",
    border: "#3a3a3a",
    button: "#f47e2c",
    "on-button": "#111111",
  },
};

const render = (params: object) => new Mailer().setTemplate("custom").render({ content: "<p>Hallo</p>", findTemplate, ...params });

describe("mails in de kleuren van de organisatie", () => {
  it("links en knoppen krijgen de kleuren uit het thema", async () => {
    const html = await render({ theme });
    expect(html).toMatch(/a \{\s*color: #f47e2c !important;/);
    expect(html).toMatch(/\.btn-primary \{\s*background-color: #f47e2c;\s*color: #111111 !important;/);
  });

  it("de achtergrond en het lettertype komen uit het thema", async () => {
    const html = await render({ theme });
    expect(html).toMatch(/background-color: #222222;\s*color: #cccccc;\s*font-family: Inter, Arial, sans-serif;/);
  });

  it("zonder thema blijft de neutrale basis-opmaak staan", async () => {
    const html = await render({ theme: null });
    expect(html).not.toContain("#f47e2c");
    expect(html).toContain("background-color: #f4f4f4;"); // de basis (css/base.css)
  });
});
