/**
 * Het logoverzicht van het beheer (GET /api/log): nieuwste eerst, per pagina,
 * en zoeken op naam, e-mail of bericht over alle regels (niet alleen de
 * geladen pagina).
 *
 * Testdata: twee reserveringen met elk een eigen logregel, plus een regel
 * waarvan de reservering is verwijderd (reservering = null).
 */
import request from "supertest";
import { EntityManager } from "@mikro-orm/mysql";
import { Log, Reservering, Voorstelling } from "../src/entities/index.js";
import { createVoorstelling } from "./reservering/createVoorstelling.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import getAuthToken from "./getAuthToken.js";
import { createTestApp, type TestApp } from "./testApp.js";

let app: TestApp;
let voorstelling: Voorstelling;

beforeAll(async () => {
  app = await createTestApp();
  await beforeAllReserveringen(app);
  voorstelling = await createVoorstelling(app.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
  await app.em.getConnection().execute("delete from logs");

  const em: EntityManager = app.em.fork();
  const uitvoering = voorstelling.uitvoeringen[0].id;
  const anna = em.create(Reservering, { naam: "Anna Jansen", email: "anna@mail.example", uitvoering } as never);
  const bert = em.create(Reservering, { naam: "Bert de Vries", email: "bert@mail.example", uitvoering } as never);
  await em.flush();

  // vaste tijden: de volgorde (nieuwste eerst) moet vastliggen
  const regel = (message: string, reservering: Reservering | null, minuut: number) => {
    const log = new Log(message, "test");
    log.reservering = reservering ?? undefined;
    log.created_at = new Date(`2030-02-01T19:${String(minuut).padStart(2, "0")}:00Z`);
    em.persist(log);
  };
  regel("Mail 'Kaarten' verzonden", anna, 1);
  regel("Betaling ontvangen", bert, 2);
  regel("Reservering verwijderd", null, 3);
  await em.flush();
});

afterAll(async () => {
  await app.close();
});

const logs = (query: Record<string, unknown>) =>
  request(app.http).get("/api/log").query(query).set("Authorization", getAuthToken());

const berichten = (body: { message: string }[]) => body.map((log) => log.message);

describe("GET /api/log", () => {
  it("geeft de regels met de nieuwste eerst", async () => {
    const res = await logs({ include: "reservering" });
    expect(res.status).toBe(200);
    expect(berichten(res.body)).toEqual(["Reservering verwijderd", "Betaling ontvangen", "Mail 'Kaarten' verzonden"]);
  });

  it("geeft per pagina het gevraagde aantal regels", async () => {
    const res = await logs({ limit: 2, page: 1 });
    expect(berichten(res.body)).toEqual(["Mail 'Kaarten' verzonden"]);
  });

  it.each([
    { zoek: "anna", gevonden: "Mail 'Kaarten' verzonden", waarop: "naam" },
    { zoek: "bert@mail", gevonden: "Betaling ontvangen", waarop: "e-mail" },
    { zoek: "verwijderd", gevonden: "Reservering verwijderd", waarop: "bericht" },
  ])("zoekt op $waarop ('$zoek') in alle regels", async ({ zoek, gevonden }) => {
    const res = await logs({ include: "reservering", zoek });
    expect(res.status).toBe(200);
    expect(berichten(res.body)).toEqual([gevonden]);
  });

  it("behandelt % en _ in de zoektekst als gewone tekens", async () => {
    const res = await logs({ zoek: "%" });
    expect(res.body).toEqual([]);
  });

  it("is alleen voor ingelogde gebruikers", async () => {
    const res = await request(app.http).get("/api/log");
    expect(res.status).toBe(401);
  });
});
