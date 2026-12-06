/** invoervalidatie (src/dto): 400 met leesbare meldingen, en ongewenste velden genegeerd */
import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE, VRIJKAART } from "./reservering/createVoorstelling.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import { User, Voorstelling } from "../src/entities/index.js";
import { generatePassword } from "../src/helpers/password.js";

let app: TestApp;
let voorstelling: Voorstelling;
const admin = () => getAuthToken("admin");

beforeAll(async () => {
  app = await createTestApp();
  await beforeAllReserveringen(app);
  await app.em.getConnection().execute("delete from users");
  voorstelling = await createVoorstelling(app.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
});

afterAll(async () => {
  await app.close();
});

describe("reservering", () => {
  const geldig = () => ({
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: { id: voorstelling.prijzen[VRIJKAART].id }, aantal: 1 }],
  });

  it("geeft alle fouten als leesbare tekst", async () => {
    const res = await request(app.http)
      .post("/api/reservering")
      .send({ ...geldig(), naam: "", email: "geen-adres", tickets: [{ prijs: {}, aantal: -1 }] });

    expect(res.status).toBe(400);
    expect(res.text.split("\n")).toEqual(
      expect.arrayContaining([
        "naam: is verplicht",
        "email: is geen geldig e-mailadres",
        "tickets.0.prijs.id: moet een geheel getal zijn",
        "tickets.0.aantal: moet minimaal 0 zijn",
      ]),
    );
  });

  // de kolommen zijn varchar(255): langer zou MySQL afkappen of weigeren
  it("weigert tekst die langer is dan in de database past", async () => {
    const res = await request(app.http)
      .post("/api/reservering")
      .send({ ...geldig(), naam: "a".repeat(256), opmerking_gebruiker: "b".repeat(256) });

    expect(res.status).toBe(400);
    expect(res.text.split("\n")).toEqual(
      expect.arrayContaining(["naam: mag maximaal 255 tekens zijn", "opmerking_gebruiker: mag maximaal 255 tekens zijn"]),
    );
  });

  it("een naam van precies 255 tekens past", async () => {
    const res = await request(app.http).post("/api/reservering").send({ ...geldig(), naam: "a".repeat(255) });
    expect(res.status).toBe(200);
  });

  it("negeert velden die de client niet mag zetten", async () => {
    const res = await request(app.http)
      .post("/api/reservering")
      .set("Authorization", admin())
      .send({ ...geldig(), wachtlijst: true, status: "paid", ingenomen: new Date() });

    expect(res.status).toBe(200);
    expect(res.body.wachtlijst).toBe(false);
    expect(res.body.ingenomen ?? null).toBeNull();
  });

  it("weigert een prijs van een andere voorstelling", async () => {
    const res = await request(app.http)
      .post("/api/reservering")
      .send({ ...geldig(), tickets: [{ prijs: { id: 999999 }, aantal: 1 }] });

    expect(res.status).toBe(400);
    expect(res.text).toBe("Prijs 999999 hoort niet bij deze voorstelling");
  });
});

describe("voorstelling", () => {
  it("zet getallen uit formuliervelden om", async () => {
    const res = await request(app.http)
      .post("/api/voorstelling")
      .set("Authorization", admin())
      .send({
        title: "t",
        description: "d",
        prijzen: [{ description: "kinderen", prijs: "7.5", role: "" }],
        uitvoeringen: [{ aanvang: new Date(), deur_open: new Date(), aantal_plaatsen: "40" }],
      });

    expect(res.status).toBe(200);
    const opgeslagen = await app.em
      .fork()
      .findOneOrFail(Voorstelling, { id: res.body.id }, { populate: ["prijzen", "uitvoeringen"], filters: false });
    expect(opgeslagen.prijzen.getItems()[0].prijs).toBe(7.5);
    expect(opgeslagen.prijzen.getItems()[0].role).toBeNull();
    expect(opgeslagen.uitvoeringen.getItems()[0].aantal_plaatsen).toBe(40);
  });
});

describe("gebruiker", () => {
  it("via de wachtwoord-vergeten-link kun je je rol niet wijzigen", async () => {
    const em = app.em.fork();
    const user = em.create(User, {
      username: "speler1",
      name: "Speler",
      email: "speler@mail.example",
      password: generatePassword(),
      role: "speler",
    });
    await em.flush();

    const nieuw = generatePassword();
    const res = await request(app.http)
      .put(`/api/user/${user.id}?token=${user.getResetToken()}`)
      .send({ password: nieuw, role: "admin" });

    expect(res.status).toBe(200);
    const na = await app.em.fork().findOneOrFail(User, { id: user.id });
    expect(na.role).toBe("speler");
    expect(await na.checkPassword(nieuw)).toBe(true);
  });
});

describe("mail", () => {
  it("een echte verzending vraagt om minstens één uitvoering", async () => {
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", admin())
      .send({ subject: "s", content: "c", uitvoeringIds: [] });

    expect(res.status).toBe(400);
    expect(res.text).toBe("uitvoeringIds: kies minstens één uitvoering");
  });
});

describe("grootte van een verzoek", () => {
  // de standaardgrens van Express (body-parser): 100 kB
  it("een body van meer dan 100 kB wordt geweigerd", async () => {
    const res = await request(app.http)
      .post("/api/auth")
      .send({ username: "anna", password: "a".repeat(101 * 1024) });
    expect(res.status).toBe(413);
  });
});
