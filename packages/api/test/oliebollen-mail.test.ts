/**
 * De mails van de oliebollenactie (themes/semprecrescendo-oliebollen/emails):
 * eigen bevestiging (ticket en confirmationPayment) voor ophalen of bezorgen,
 * de rest (voettekst, opmaak) via symlinks uit themes/semprecrescendo.
 *
 * Echt: de templates en de Mailer. Nep: de reservering (alleen wat de mail
 * gebruikt) en de config: de templates komen eerst uit het oliebollenthema,
 * zoals de API dat met THEME_DIR doet (zie theme-dir.test.ts).
 */
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { Mailer } from "../src/mail/mailer.js";
import { reserveringMailParams, reserveringSubject } from "../src/mail/reservering-mail.js";
import type { Reservering } from "../src/entities/Reservering.js";

const roots = [
  resolve(import.meta.dirname, "../../../themes/semprecrescendo-oliebollen/emails"),
  resolve(import.meta.dirname, "../emails"),
];

/** zoals findTemplate in de API, met het oliebollenthema voorop */
function findTemplate(path: string) {
  const file = extname(path) ? path : `${path}.ejs`;
  return roots.map((root) => resolve(root, file)).find((candidate) => existsSync(candidate));
}

const pakket = { description: "2 zakken oliebollen", prijs: 11 };
const bezorging = { description: "Bezorging", prijs: 1 };

/** een bestelling: 2 zakken, afhalen op zaterdag 20 februari 2027 bij de kraam, betaald */
function bestelling(extra: Record<string, unknown> = {}) {
  return {
    naam: "Anna",
    opmerking_gebruiker: "",
    openstaandBedrag: 0,
    ticketAggregates: [{ aantal: 1, prijs: pakket }],
    uitvoering: {
      aanvang: new Date(2027, 1, 20, 9, 0),
      voorstelling: { title: "Oliebollenactie", locatie: "Bij de kraam voor Albert Heijn<br>Dorpsstraat 27" },
    },
    getTicketUrl: () => "https://oliebollen.example/reserveren/r1/details",
    getQrUrl: () => "https://oliebollen.example/qr/r1.png",
    getEditLink: () => "https://oliebollen.example/reserveren/r1",
    getBetalingUrl: () => "https://oliebollen.example/reserveren/r1/betalen",
    getMailUrl: () => "https://oliebollen.example/mail/r1",
    ...extra,
  } as unknown as Reservering;
}

/** met bezorging aan huis, op dit adres */
const bezorgd = (adres: string) =>
  bestelling({ opmerking_gebruiker: adres, ticketAggregates: [{ aantal: 1, prijs: pakket }, { aantal: 1, prijs: bezorging }] });

const mail = (reservering: Reservering, template = "confirmationPayment") =>
  new Mailer().setTemplate("index").render({ ...reserveringMailParams(reservering, template), findTemplate });

describe("Oliebollen: de bevestiging bij ophalen", () => {
  it("noemt de dag met de vaste tijden en de ophaallocatie uit het beheer", async () => {
    const html = await mail(bestelling());

    expect(html).toContain("zaterdag 20 februari tussen 9.00 en 15.00 uur");
    expect(html).toContain("Bij de kraam voor Albert Heijn<br>Dorpsstraat 27");
  });

  it("heeft de QR-code voor de kraam", async () => {
    expect(await mail(bestelling())).toContain('src="https://oliebollen.example/qr/r1.png"');
  });

  it("noemt de bestelling, het bedrag en dat het betaald is", async () => {
    const html = await mail(bestelling());

    expect(html).toContain("2 zakken oliebollen");
    expect(html).toMatch(/€\s11,00/);
    expect(html).toContain("Je bestelling is reeds betaald.");
  });
});

describe("Oliebollen: de bevestiging bij bezorgen", () => {
  it("noemt de dag met de vaste tijden en het bezorgadres", async () => {
    const html = await mail(bezorgd("Dorpsstraat 1, Diepenveen"));

    expect(html).toContain("zaterdag 20 februari tussen 10.00 en 16.00 uur</strong> bij jou thuis");
    expect(html).toContain("Dorpsstraat 1, Diepenveen");
    expect(html).not.toContain("Ophaallocatie");
  });

  it("zonder QR-code: niemand komt iets ophalen", async () => {
    expect(await mail(bezorgd("Dorpsstraat 1"))).not.toContain("qr/r1.png");
  });

  it("het bedrag is met de bezorging", async () => {
    expect(await mail(bezorgd("Dorpsstraat 1"))).toMatch(/€\s12,00/); // 11 + 1
  });

  // het adres typt de bezoeker zelf
  it("toont het adres als tekst, niet als html", async () => {
    const html = await mail(bezorgd('<script>alert("x")</script>'));

    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("Oliebollen: nog niet betaald", () => {
  it("een knop om te betalen, en nog geen QR-code", async () => {
    const html = await mail(bestelling({ openstaandBedrag: 11 }), "ticket");

    expect(html).toContain('href="https://oliebollen.example/reserveren/r1/betalen"');
    expect(html).not.toContain("qr/r1.png");
  });
});

describe("Oliebollen: wat de mail met Sempre Crescendo deelt", () => {
  it("de voettekst van Sempre Crescendo, via de symlink", async () => {
    expect(await mail(bestelling())).toContain("Sempre Crescendo ·");
  });

  it("gaat niet over kaarten of voorstellingen", async () => {
    // de tekst die de lezer ziet: zonder de opmaak (de css heeft commentaar over kaarten)
    const tekst = (await mail(bestelling()))
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]*>/g, " ");

    expect(tekst).not.toMatch(/kaart|voorstelling/i);
  });
});

describe("Oliebollen: het onderwerp", () => {
  // het onderwerp uit de code ("Je kaarten voor …") vervangt het thema met emails/subjects/<mail>.ejs
  it.each([{ mail: "ticket" }, { mail: "confirmationPayment" }])("$mail: over de bestelling oliebollen en de dag", async ({ mail }) => {
    const subject = await reserveringSubject(bestelling(), mail, "Je kaarten voor …", findTemplate);

    expect(subject).toBe("Je bestelling oliebollen voor zaterdag 20 februari");
  });

  it("zonder eigen onderwerp in het thema: dat uit de code", async () => {
    expect(await reserveringSubject(bestelling(), "wachtlijst", "Je staat op de wachtlijst", findTemplate)).toBe("Je staat op de wachtlijst");
  });
});
