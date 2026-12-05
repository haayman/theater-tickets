/**
 * De online versie van een mail (GET /api/reservering/:id/mail?template=…),
 * gelinkt vanuit de mail zelf. Iedereen met een reserverings-id kan hem
 * opvragen: alleen bekende mailtemplates, en nooit foutdetails naar buiten.
 */
import request from "supertest";
import { createTestApp, type TestApp } from "../testApp.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE } from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import type { Voorstelling } from "../../src/entities/index.js";
import { ReserveringMail } from "../../src/mail/reservering-mail.js";

let app: TestApp;
let voorstelling: Voorstelling;

beforeAll(async () => {
  app = await createTestApp();
  await beforeAllReserveringen(app);
  voorstelling = await createVoorstelling(app.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
});

afterAll(async () => {
  await app.close();
});

async function reserveringId() {
  const { reservering } = await createReservering(request(app.http), {
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
  });
  return reservering.body.id as string;
}

const online = (id: string, query: Record<string, string>) => request(app.http).get(`/api/reservering/${id}/mail`).query(query);

describe("de online versie van een mail", () => {
  it("toont de mail met de kaarten", async () => {
    const res = await online(await reserveringId(), { template: "ticket" });
    expect(res.status).toBe(200);
    expect(res.text).toContain("hier zijn je kaarten");
  });

  it.each([
    { template: "../package.json", waarom: "een bestand buiten de mails" },
    { template: "../config/default.js", waarom: "de configuratie" },
    { template: "partials/head", waarom: "een stukje van een mail" },
    { template: "welkom", waarom: "een mail die niet over een reservering gaat" },
  ])("alleen bekende mails: $waarom geeft 404", async ({ template }) => {
    const res = await online(await reserveringId(), { template });
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("theater-tickets"); // niets uit het bestand
  });

  it("een onbekende reservering geeft 404", async () => {
    const res = await online("00000000-0000-0000-0000-000000000000", { template: "ticket" });
    expect(res.status).toBe(404);
  });

  it("de mail over terugstorten zonder bedrag (dat staat niet in de url): 'je krijgt je geld terug'", async () => {
    const res = await online(await reserveringId(), { template: "teruggestort" });
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/je krijgt je geld terug/);
  });

  it("andere parameters in de url doen niets: geen verzonnen bedrag of ander thema", async () => {
    const res = await online(await reserveringId(), { template: "teruggestort", bedrag: "999", theme: "kapot" });
    expect(res.status).toBe(200);
    expect(res.text).not.toMatch(/€\u00a0999/); // geen verzonnen bedrag uit de url
    expect(res.text).toMatch(/je krijgt je geld terug/);
  });

  it("een fout bij het maken van de mail: een korte melding, geen details", async () => {
    // nep: het renderen gaat mis, met details die niet naar buiten mogen
    vi.spyOn(ReserveringMail, "render").mockRejectedValueOnce(new Error("teruggestort.ejs:4 bedrag is not defined"));
    const res = await online(await reserveringId(), { template: "ticket" });
    expect(res.status).toBe(500);
    expect(res.text).toBe("Deze mail kan nu niet getoond worden");
  });
});
