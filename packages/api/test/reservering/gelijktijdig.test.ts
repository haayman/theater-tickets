/**
 * Twee verwerkingen van dezelfde reservering tegelijk (bv. reserveringUpdated
 * en verwerkRefunds) mogen niet dubbel terugbetalen.
 */
import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "../testApp.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE } from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { refundRequests } from "../mollie/MockMollieClient.js";
import { ReserveringUpdatedProcessor } from "../../src/queues/processors/reservering-updated.processor.js";
import { VerwerkRefundsProcessor } from "../../src/queues/processors/verwerk-refunds.processor.js";
import type { Voorstelling } from "../../src/entities/index.js";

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

async function betaaldeReserveringOmTeRefunden() {
  const { reservering } = await createReservering(request(app.http), {
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
  });
  const id = reservering.body.id;
  // beide tickets moeten worden terugbetaald (positief saldo)
  await app.em.getConnection().execute("update tickets set saldo = 10 where reservering_id = ?", [id]);
  nodemailerMock.mock.reset();
  refundRequests.length = 0;
  return id;
}

describe("gelijktijdige verwerking", () => {
  it("betaalt maar één keer terug als twee jobs tegelijk lopen", async () => {
    const id = await betaaldeReserveringOmTeRefunden();

    await Promise.all([
      app.get(ReserveringUpdatedProcessor).process({ data: id }),
      app.get(VerwerkRefundsProcessor).process(),
    ]);

    expect(refundRequests).toHaveLength(1);
    expect(refundRequests[0].amount).toBe(20);
    const teruggestort = nodemailerMock.mock.getSentMail().filter((m) => /teruggestort/.test(m.subject));
    expect(teruggestort).toHaveLength(1);
  });

  it("geeft een vaste idempotency-key mee, zodat een retry niet dubbel terugbetaalt", async () => {
    const id = await betaaldeReserveringOmTeRefunden();

    await app.get(VerwerkRefundsProcessor).process();

    expect(refundRequests).toHaveLength(1);
    expect(refundRequests[0].idempotencyKey).toMatch(/^refund:tr_\w+:\d+,\d+:20\.00$/);
  });
});
