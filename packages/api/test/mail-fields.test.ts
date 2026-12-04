/**
 * velden in een vrije mail: de editor zet <span data-field="naam">Naam</span>
 * in de inhoud, de server vervangt dat per reservering door de waarde.
 * De entiteiten staan alleen in het geheugen; de app is er voor de ORM
 * (zonder die werken de collecties van een reservering niet).
 */
import { createTestApp, type TestApp } from "./testApp.js";
import { fillFields, MAIL_FIELDS } from "../src/mail/fields.js";
import { Reservering } from "../src/entities/Reservering.js";
import { Uitvoering } from "../src/entities/Uitvoering.js";
import { Voorstelling } from "../src/entities/Voorstelling.js";
import { Prijs } from "../src/entities/Prijs.js";
import { Ticket } from "../src/entities/Ticket.js";
import { getEditLink, getTicketUrl } from "../src/helpers/urls.js";

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp();
});
afterAll(async () => {
  await app.close();
});

const field = (key: string, label = key) => `<span data-field="${key}">${label}</span>`;

/**
 * Anna, 2 kaarten van €12,50 voor "Lear Niet" op zaterdag 4 december 2027 om
 * 20:00 (zaal open 19:30, matiné), één betaald
 */
function annasReservering() {
  const voorstelling = new Voorstelling();
  voorstelling.title = "Lear Niet";
  voorstelling.description = "<p>Een <b>komedie</b></p><p>Met pauze</p>";
  voorstelling.url = "https://www.jatheater.nl/lear/";
  voorstelling.locatie = "Schouwburg\nZaal 2"; // oudere, gewone tekst
  voorstelling.opmerkingen = "<p>Rolstoel: bel even</p>";
  voorstelling.poster = "https://img.example/lear.jpg";
  const uitvoering = new Uitvoering({
    aantal_plaatsen: 100,
    aanvang: new Date(2027, 11, 4, 20, 0),
    deur_open: new Date(2027, 11, 4, 19, 30),
    extra_text: "matiné",
  });
  uitvoering.voorstelling = voorstelling;

  const prijs = new Prijs({ description: "volwassenen", prijs: 12.5 });

  const reservering = new Reservering();
  reservering.naam = "Anna <de Vries>";
  reservering.email = "anna@mail.example";
  reservering.uitvoering = uitvoering;
  // saldo van een ticket: betaald min de prijs, dus 0 voor de betaalde en -12,50 voor de andere
  reservering.tickets.add(new Ticket(prijs, true, 0), new Ticket(prijs, false, -12.5));
  return reservering;
}

describe("fillFields: een veld wordt de waarde uit de reservering", () => {
  let reservering: Reservering;
  beforeAll(() => {
    reservering = annasReservering();
  });

  /** links bevatten het id van de reservering, dat pas in de test bekend is */
  const expected: { key: string; waarde: string | ((id: string) => string) }[] = [
    { key: "naam", waarde: "Anna &lt;de Vries&gt;" },
    { key: "email", waarde: "anna@mail.example" },
    { key: "link_kaarten", waarde: (id) => `<a href="${getTicketUrl(id)}">Kaarten bekijken</a>` },
    { key: "link_wijzigen", waarde: (id) => `<a href="${getEditLink(id)}">Bestelling wijzigen</a>` },
    { key: "voorstelling", waarde: "Lear Niet" },
    // tekst met opmaak uit de editor van de voorstelling; alinea's worden regels (het veld staat zelf in een alinea)
    { key: "omschrijving", waarde: "Een <b>komedie</b><br>Met pauze" },
    {
      key: "afbeelding",
      waarde: '<img src="https://img.example/lear.jpg" alt="Lear Niet" style="display: block; width: 100%; height: auto">',
    },
    { key: "website", waarde: '<a href="https://www.jatheater.nl/lear/">www.jatheater.nl/lear</a>' },
    // gewone tekst: veilig gemaakt, met de regeleinden
    { key: "locatie", waarde: "Schouwburg<br>Zaal 2" },
    { key: "opmerkingen", waarde: "Rolstoel: bel even" },
    { key: "datum", waarde: "zaterdag 4 december 2027 om 20:00" },
    { key: "deur_open", waarde: "19:30" },
    { key: "extra_text", waarde: "matiné" },
    { key: "aantal", waarde: "2" },
    // bedragen met een vaste spatie (\u00a0): € en het bedrag blijven bij elkaar
    { key: "bedrag", waarde: "€\u00a025,00" },
  ];

  it.each(expected)("$key", ({ key, waarde }) => {
    const html = typeof waarde === "function" ? waarde(reservering.id) : waarde;
    expect(fillFields(`<p>${field(key)}</p>`, reservering)).toBe(`<p>${html}</p>`);
  });

  it("elk veld dat de editor aanbiedt heeft hierboven een test", () => {
    expect(MAIL_FIELDS.map((mailField) => mailField.key)).toEqual(expected.map((row) => row.key));
  });
});

describe("fillFields: overige gevallen", () => {
  it("de tekst eromheen blijft staan, ook bij meerdere velden", () => {
    const html = `<p>Beste ${field("naam", "Naam")},</p><p>tot ${field("datum", "Datum en tijd")}!</p>`;
    expect(fillFields(html, annasReservering())).toBe(
      "<p>Beste Anna &lt;de Vries&gt;,</p><p>tot zaterdag 4 december 2027 om 20:00!</p>",
    );
  });

  it("een veld zonder waarde blijft leeg (een uitvoering zonder extra tekst)", () => {
    const reservering = annasReservering();
    reservering.uitvoering.extra_text = undefined;
    expect(fillFields(`<p>Voorstelling${field("extra_text")}</p>`, reservering)).toBe("<p>Voorstelling</p>");
  });

  // de positie van de afbeelding komt uit de editor (data-align); align werkt ook in Outlook, float in de rest
  it.each([
    {
      align: "left",
      img: '<img src="https://img.example/lear.jpg" alt="Lear Niet" align="left" style="float: left; width: 40%; height: auto; margin: 0 16px 8px 0">',
    },
    {
      align: "right",
      img: '<img src="https://img.example/lear.jpg" alt="Lear Niet" align="right" style="float: right; width: 40%; height: auto; margin: 0 0 8px 16px">',
    },
  ])("afbeelding met data-align=$align: de tekst ernaast", ({ align, img }) => {
    const html = `<p><span data-field="afbeelding" data-align="${align}">Afbeelding</span>Hallo</p>`;
    expect(fillFields(html, annasReservering())).toBe(`<p>${img}Hallo</p>`);
  });

  // de maat (data-size) geldt naast de tekst: klein 25%, middel 40% (standaard), groot 60%
  it.each([
    { size: "small", width: "25%" },
    { size: "large", width: "60%" },
  ])("afbeelding links met data-size=$size: $width breed", ({ size, width }) => {
    const html = `<span data-field="afbeelding" data-align="left" data-size="${size}">Afbeelding</span>`;
    expect(fillFields(html, annasReservering())).toContain(`style="float: left; width: ${width};`);
  });

  it("over de volle breedte telt de maat niet", () => {
    const html = '<span data-field="afbeelding" data-size="small">Afbeelding</span>';
    expect(fillFields(html, annasReservering())).toContain('style="display: block; width: 100%;');
  });

  it("een onbekend veld geeft een fout", () => {
    expect(() => fillFields(field("geheim"), annasReservering())).toThrow("Onbekend veld 'geheim' in de inhoud");
  });
});
