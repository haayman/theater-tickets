/** invoervalidatie (src/dto): 400 met leesbare meldingen, en ongewenste velden genegeerd */
import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE, VRIJKAART } from "./reservering/createVoorstelling.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import { User, Voorstelling } from "../src/entities/index.js";

let t: TestApp;
let voorstelling: Voorstelling;
const admin = () => getAuthToken("admin");

beforeAll(async () => {
  t = await createTestApp();
  await beforeAllReserveringen(t);
  await t.em.getConnection().execute("delete from users");
  voorstelling = await createVoorstelling(t.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(t);
});

afterAll(async () => {
  await t.close();
});

describe("reservering", () => {
  const geldig = () => ({
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: { id: voorstelling.prijzen[VRIJKAART].id }, aantal: 1 }],
  });

  it("geeft alle fouten als leesbare tekst", async () => {
    const res = await request(t.http)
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

  it("negeert velden die de client niet mag zetten", async () => {
    const res = await request(t.http)
      .post("/api/reservering")
      .set("Authorization", admin())
      .send({ ...geldig(), wachtlijst: true, status: "paid", ingenomen: new Date() });

    expect(res.status).toBe(200);
    expect(res.body.wachtlijst).toBe(false);
    expect(res.body.ingenomen ?? null).toBeNull();
  });

  it("weigert een prijs van een andere voorstelling", async () => {
    const res = await request(t.http)
      .post("/api/reservering")
      .send({ ...geldig(), tickets: [{ prijs: { id: 999999 }, aantal: 1 }] });

    expect(res.status).toBe(400);
    expect(res.text).toBe("Prijs 999999 hoort niet bij deze voorstelling");
  });
});

describe("voorstelling", () => {
  it("zet getallen uit formuliervelden om", async () => {
    const res = await request(t.http)
      .post("/api/voorstelling")
      .set("Authorization", admin())
      .send({
        title: "t",
        description: "d",
        prijzen: [{ description: "kinderen", prijs: "7.5", role: "" }],
        uitvoeringen: [{ aanvang: new Date(), deur_open: new Date(), aantal_plaatsen: "40" }],
      });

    expect(res.status).toBe(200);
    const opgeslagen = await t.em
      .fork()
      .findOneOrFail(Voorstelling, { id: res.body.id }, { populate: ["prijzen", "uitvoeringen"], filters: false });
    expect(opgeslagen.prijzen.getItems()[0].prijs).toBe(7.5);
    expect(opgeslagen.prijzen.getItems()[0].role).toBeNull();
    expect(opgeslagen.uitvoeringen.getItems()[0].aantal_plaatsen).toBe(40);
  });
});

describe("gebruiker", () => {
  it("via de wachtwoord-vergeten-link kun je je rol niet wijzigen", async () => {
    const em = t.em.fork();
    const user = em.create(User, {
      username: "speler1",
      name: "Speler",
      email: "speler@mail.example",
      password: "oud",
      role: "speler",
    });
    await em.flush();

    const res = await request(t.http)
      .put(`/api/user/${user.id}?hash=${user.getHash()}`)
      .send({ password: "nieuw", role: "admin" });

    expect(res.status).toBe(200);
    const na = await t.em.fork().findOneOrFail(User, { id: user.id });
    expect(na.role).toBe("speler");
    expect(await na.checkPassword("nieuw")).toBe(true);
  });
});

describe("mail", () => {
  it("een echte verzending vraagt om minstens één uitvoering", async () => {
    const res = await request(t.http)
      .post("/api/mail")
      .set("Authorization", admin())
      .send({ subject: "s", content: "c", uitvoeringIds: [] });

    expect(res.status).toBe(400);
    expect(res.text).toBe("uitvoeringIds: kies minstens één uitvoering");
  });
});
