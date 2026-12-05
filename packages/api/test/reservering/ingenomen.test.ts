import request from "supertest";
import { Reservering, Voorstelling } from "../../src/entities/index.js";
import { createVoorstelling } from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import getAuthToken from "../getAuthToken.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { createTestApp, TestApp } from "../testApp.js";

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

/** betaalde reservering van één kaartje; geeft het id terug */
async function createPaidReservering(): Promise<string> {
  const { reservering } = await createReservering(request(app.http), {
    naam: "Bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[0].id,
    tickets: [{ prijs: voorstelling.prijzen[0], aantal: 1 }],
  });
  return reservering.body.id;
}

const markIngenomen = (id: string, role: "kassa" | "admin" | "speler") =>
  request(app.http).put(`/api/reservering/${id}/ingenomen`).set("Authorization", getAuthToken(role));

const ingenomenInDatabase = async (id: string) =>
  (await app.em.fork().findOneOrFail(Reservering, { id })).ingenomen;

describe("gezien bij kassa", () => {
  it("de kassa zet een reservering op ingenomen", async () => {
    const id = await createPaidReservering();

    const res = await markIngenomen(id, "kassa");

    expect(res.status).toBe(200);
    expect(await ingenomenInDatabase(id)).toBeInstanceOf(Date);
  });

  it("een tweede keer geeft een melding dat de reservering al ingenomen is", async () => {
    const id = await createPaidReservering();
    await markIngenomen(id, "kassa").expect(200);

    const res = await markIngenomen(id, "kassa");

    expect(res.status).toBe(405);
  });

  // admin logt vaak in en mag niet per ongeluk op de knop drukken
  it.each([{ role: "admin" as const }, { role: "speler" as const }])(
    "$role kan een reservering niet op ingenomen zetten",
    async ({ role }) => {
      const id = await createPaidReservering();

      const res = await markIngenomen(id, role);

      expect(res.status).toBe(403);
      expect(await ingenomenInDatabase(id)).toBeNull();
    },
  );

  it("zonder inloggen kan het niet", async () => {
    const id = await createPaidReservering();

    const res = await request(app.http).put(`/api/reservering/${id}/ingenomen`);

    expect(res.status).toBe(401);
  });
});

describe("een ingenomen reservering ligt vast", () => {
  it("kan niet meer gewijzigd worden", async () => {
    const id = await createPaidReservering();
    await markIngenomen(id, "kassa").expect(200);

    const res = await request(app.http)
      .put(`/api/reservering/${id}`)
      .send({
        id,
        naam: "Andere naam",
        uitvoering: voorstelling.uitvoeringen[0].id,
        tickets: [{ prijs: voorstelling.prijzen[0], aantal: 1 }],
      });

    expect(res.status).toBe(405);
    expect((await app.em.fork().findOneOrFail(Reservering, { id })).naam).toBe("Bezoeker");
  });

  it("kan niet meer geannuleerd worden", async () => {
    const id = await createPaidReservering();
    await markIngenomen(id, "kassa").expect(200);

    const res = await request(app.http).delete(`/api/reservering/${id}`);

    expect(res.status).toBe(405);
    expect(await app.em.fork().findOne(Reservering, { id })).not.toBeNull();
  });
});
