import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "./testApp.js";
import { User } from "../src/entities/User.js";
import { generatePassword } from "../src/helpers/password.js";
import { Voorstelling } from "../src/entities/Voorstelling.js";
import { Reservering } from "../src/entities/Reservering.js";

/** de html zonder style-attributen: juice zet de css ook inline (zie mailer.ts); hier gaat het om de tekst */
const withoutStyle = (html: unknown) => String(html).replace(/ style="[^"]*"/g, "");

let app: TestApp;
let admin: User;
let adminToken: string;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  const connection = app.em.getConnection();
  await connection.execute("delete from users");
  await connection.execute("delete from tickets");
  await connection.execute("delete from reserveringen");
  await connection.execute("delete from voorstellingen");
  nodemailerMock.mock.reset();

  const em = app.em.fork();
  admin = em.create(User, {
    username: "admin",
    name: "Beheerder",
    email: "admin@mail.example",
    password: generatePassword(),
    role: "admin",
  });
  await em.flush();
  adminToken = `Bearer ${admin.getAuthToken()}`;
});

describe("POST /api/user/forgotten", () => {
  it("stuurt een mail met een link om het wachtwoord te wijzigen", async () => {
    const res = await request(app.http).post("/api/user/forgotten").send({ username: "admin" });
    expect(res.status).toBe(200);
    expect(res.text).toBe("mail verstuurd");

    const [mail] = nodemailerMock.mock.getSentMail();
    expect(mail.subject).toMatch(/Wachtwoord vergeten/);
    expect(mail.to).toBe('"Beheerder" <admin@mail.example>');
    const token = String(mail.html).match(new RegExp(`/forgotten/${admin.id}/([^"]+)"`))?.[1];
    expect(admin.checkResetToken(token)).toBe(true);
  });

  // anders is uit te zoeken welke gebruikersnamen bestaan
  it("antwoordt bij een onbekende gebruiker hetzelfde, maar mailt niemand", async () => {
    const res = await request(app.http).post("/api/user/forgotten").send({ username: "onbekend" });
    expect(res.status).toBe(200);
    expect(res.text).toBe("mail verstuurd");
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
  });
});

const field = (key: string, label: string) => `<span data-field="${key}">${label}</span>`;

/** "title1" op 1 februari 2030 om 20:00, met een reservering voor Anna en een voor Bert */
async function uitvoeringMetReserveringen() {
  const em = app.em.fork();
  const voorstelling = em.create(Voorstelling, {
    title: "title1",
    description: "d",
    prijzen: [{ description: "volwassenen", prijs: 10 }],
    uitvoeringen: [{ aanvang: new Date(2030, 1, 1, 20), deur_open: new Date(2030, 1, 1, 19), aantal_plaatsen: 20 }],
  } as any);
  await em.flush();
  const uitvoering = voorstelling.uitvoeringen.getItems()[0];
  for (const naam of ["Anna", "Bert"]) {
    em.create(Reservering, { naam, email: `${naam.toLowerCase()}@mail.example`, uitvoering } as any);
  }
  await em.flush();
  return uitvoering;
}

/** een voorstelling "leeg" op 1 maart 2030 om 20:00 (matiné), zonder reserveringen */
async function uitvoeringZonderReserveringen() {
  const em = app.em.fork();
  const voorstelling = em.create(Voorstelling, {
    title: "leeg",
    description: "d",
    prijzen: [{ description: "volwassenen", prijs: 10 }],
    uitvoeringen: [
      { aanvang: new Date(2030, 2, 1, 20), deur_open: new Date(2030, 2, 1, 19), aantal_plaatsen: 20, extra_text: "matiné" },
    ],
  } as any);
  await em.flush();
  return voorstelling.uitvoeringen.getItems()[0];
}

describe("POST /api/mail", () => {
  it("test: stuurt alleen naar de ingelogde gebruiker en geeft de mail terug", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "Belangrijk", content: "<p>het regent</p>", uitvoeringIds: [uitvoering.id], test: true });

    expect(res.status).toBe(200);
    expect(withoutStyle(res.text)).toContain("<p>het regent</p>");

    const mails = nodemailerMock.mock.getSentMail();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('"Beheerder" <admin@mail.example>');
    expect(mails[0].subject).toMatch(/Belangrijk/);
  });

  it("test: gevuld met een reservering van de gekozen uitvoering, met een echte link", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({
        subject: "Aanvang later",
        content: `<p>${field("voorstelling", "Voorstelling")} op ${field("datum", "Datum en tijd")}</p><p>${field("link_wijzigen", "Bestelling wijzigen")}</p>`,
        uitvoeringIds: [uitvoering.id],
        test: true,
      });

    expect(res.status).toBe(200);
    expect(withoutStyle(res.text)).toContain("<p>title1 op vrijdag 1 februari 2030 om 20:00</p>");
    expect(withoutStyle(res.text)).toMatch(/<p><a href="[^"]+\/reserveren\/[0-9a-f-]{36}">Bestelling wijzigen<\/a><\/p>/);
  });

  it("test met een uitvoering zonder reserveringen: een voorbeeld met jouw naam en 2 kaarten, dat niet bewaard wordt", async () => {
    const uitvoering = await uitvoeringZonderReserveringen();
    const content = ["naam", "voorstelling", "extra_text", "aantal", "bedrag", "link_wijzigen"]
      .map((key) => field(key, key))
      .join(" | ");
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: `<p>${content}</p>`, uitvoeringIds: [uitvoering.id], test: true });

    // 2 kaarten van €10 (de prijs van de voorstelling); de link met een verzonnen id
    expect(withoutStyle(res.text)).toMatch(
      /<p>Beheerder \| leeg \| matiné \| 2 \| €\u00a020,00 \| <a href="[^"]+\/reserveren\/[0-9a-f-]{36}">Bestelling wijzigen<\/a><\/p>/,
    );
    expect(await app.em.fork().count(Reservering, {})).toBe(0);
  });

  it("alleen een voorbeeld: geeft de mail terug en verstuurt niets", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: "<p>het regent</p>", uitvoeringIds: [uitvoering.id], test: true, previewOnly: true });

    expect(res.status).toBe(200);
    expect(withoutStyle(res.text)).toContain("<p>het regent</p>");
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
  });

  it("een lege regel uit de editor (lege alinea) blijft een lege regel", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: "<p>Hallo</p><p></p><p>Groet</p>", uitvoeringIds: [uitvoering.id], test: true });

    // een lege <p> heeft geen hoogte; met een vaste spatie wel
    expect(withoutStyle(res.text)).toContain("<p>Hallo</p><p>&nbsp;</p><p>Groet</p>");
  });

  it("ook een test vraagt om een uitvoering", async () => {
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: "<p>y</p>", test: true });

    expect(res.status).toBe(400);
    expect(res.text).toContain("kies minstens één uitvoering");
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
  });

  it("stuurt iedereen met een reservering voor de uitvoeringen een mail met zijn eigen gegevens", async () => {
    const uitvoering = await uitvoeringMetReserveringen();

    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({
        subject: "Aanvang later",
        content: `<p>Beste ${field("naam", "Naam")}, ${field("voorstelling", "Voorstelling")} begint later</p>`,
        uitvoeringIds: [uitvoering.id],
      });

    expect(res.status).toBe(200);
    expect(res.text).toBe("2 mails verzonden");
    const mails = nodemailerMock.mock.getSentMail().sort((one, other) => String(one.to).localeCompare(String(other.to)));
    expect(mails.map((mail) => mail.to)).toEqual(['"Anna" <anna@mail.example>', '"Bert" <bert@mail.example>']);
    expect(withoutStyle(mails[0].html)).toContain("<p>Beste Anna, title1 begint later</p>");
    expect(withoutStyle(mails[1].html)).toContain("<p>Beste Bert, title1 begint later</p>");
  });

  it("een onbekend veld geeft een melding en verstuurt niets", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: `<p>${field("geheim", "Geheim")}</p>`, uitvoeringIds: [uitvoering.id] });

    expect(res.status).toBe(400);
    expect(res.text).toBe("Onbekend veld 'geheim' in de inhoud");
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
  });

  it("ejs in de inhoud wordt niet uitgevoerd", async () => {
    const uitvoering = await uitvoeringMetReserveringen();
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "x", content: "<p><%= 6 * 7 %></p>", uitvoeringIds: [uitvoering.id], test: true });

    expect(withoutStyle(res.text)).toContain("<p><%= 6 * 7 %></p>");
    expect(withoutStyle(res.text)).not.toContain("<p>42</p>");
  });

  it("is alleen voor beheerders", async () => {
    const res = await request(app.http).post("/api/mail").send({ subject: "x", content: "y", test: true });
    expect(res.status).toBe(401);
  });
});

describe("GET /api/mail/fields", () => {
  it("geeft de velden die in een mail kunnen, met hun label", async () => {
    const res = await request(app.http).get("/api/mail/fields").set("Authorization", adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toContainEqual({ key: "naam", label: "Naam", group: "Bezoeker" });
    expect(res.body).toContainEqual({ key: "link_wijzigen", label: "Bestelling wijzigen", group: "Links" });
    // de editor toont de afbeelding zelf in plaats van een blokje
    expect(res.body).toContainEqual({ key: "afbeelding", label: "Afbeelding", group: "Voorstelling", kind: "image" });
  });

  it("de velden staan per groep bij elkaar, in deze volgorde", async () => {
    const res = await request(app.http).get("/api/mail/fields").set("Authorization", adminToken);
    const groups = res.body.map((field: { group: string }) => field.group);
    expect([...new Set(groups)]).toEqual(["Bezoeker", "Links", "Voorstelling", "Uitvoering", "Bestelling"]);
    // elke groep in één aaneengesloten stuk
    const changes = groups.filter((group: string, index: number) => group !== groups[index - 1]);
    expect(changes).toHaveLength(5);
  });

  it("is alleen voor beheerders", async () => {
    const res = await request(app.http).get("/api/mail/fields");
    expect(res.status).toBe(401);
  });
});
