/**
 * Verwerking van betalingen: idempotent bij herhaalde webhooks, en ook zonder
 * webhook (bezoeker komt terug van Mollie, "opnieuw versturen", "betalen").
 */
import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "../testApp.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE } from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { mockPayment } from "../mollie/mockPayment.js";
import type { Voorstelling } from "../../src/entities/index.js";

let t: TestApp;
let voorstelling: Voorstelling;

beforeAll(async () => {
  t = await createTestApp();
  await beforeAllReserveringen(t);
  voorstelling = await createVoorstelling(t.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(t);
});

afterAll(async () => {
  await t.close();
});

const nieuweReservering = {
  naam: "bezoeker",
  email: "bezoeker@mail.example",
  tickets: [] as unknown[],
  uitvoering: 0,
};

function reservering() {
  return {
    ...nieuweReservering,
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
  };
}

const onderwerpen = () => nodemailerMock.mock.getSentMail().map((m) => m.subject);

describe("betalingen verwerken", () => {
  it("een herhaalde webhook doet niets meer", async () => {
    const { reservering: res } = await createReservering(request(t.http), reservering());
    const id = res.body.id;
    const paymentId = res.body.payments[0].payment_id;
    expect(t.queues.jobsFor("verwerkTekoop")).toHaveLength(1);
    const mailsNaEerste = onderwerpen().length;

    // Mollie stuurt dezelfde webhook nog eens (retry, of na een refund)
    const webhook = await request(t.http).post(`/api/payment/bank/${id}`).send({ id: paymentId });
    expect(webhook.status).toBe(200);

    expect(t.queues.jobsFor("verwerkTekoop")).toHaveLength(1);
    expect(onderwerpen()).toHaveLength(mailsNaEerste);
  });

  describe("na een mislukte betaling", () => {
    async function verlopenBetaling() {
      const { reservering: res } = await createReservering(request(t.http), reservering(), "expired");
      mockPayment("open"); // klaar voor een eventuele nieuwe betaling bij Mollie
      return res.body.id as string;
    }

    it("bekijken maakt geen nieuwe betaling aan", async () => {
      const id = await verlopenBetaling();

      const res = await request(t.http).get(`/api/reservering/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.payments.map((p) => p.status)).toEqual(["expired"]);
      expect(res.body.status).toBe("expired"); // zodat 'done' naar 'mislukt' gaat
    });

    it("'betalen' maakt een nieuwe betaling aan", async () => {
      const id = await verlopenBetaling();

      const betalen = await request(t.http).post(`/api/reservering/${id}/newPayment`);
      expect(betalen.body.paymentUrl).toBeDefined();
    });
  });

  describe("zonder webhook (bv. op localhost)", () => {
    async function betaaldZonderWebhook() {
      mockPayment("paid"); // bij Mollie betaald, maar de webhook komt nooit aan
      const res = await request(t.http).post("/api/reservering").send(reservering());
      expect(res.status).toBe(200);
      nodemailerMock.mock.reset();
      return res.body.id as string;
    }

    it("'opnieuw versturen' verwerkt eerst de betaling en stuurt de kaarten", async () => {
      const id = await betaaldZonderWebhook();

      const res = await request(t.http).get(`/api/reservering/${id}/resend`);
      expect(res.status).toBe(200);

      expect(onderwerpen()).toEqual(
        expect.arrayContaining([expect.stringMatching(/Kaarten voor 2x/)]),
      );
      expect(onderwerpen().some((s) => /herinnering|mislukt/i.test(s))).toBe(false);
    });

    it("terug van Mollie: door naar 'done'", async () => {
      const id = await betaaldZonderWebhook();

      const res = await request(t.http).get(`/api/payment/done/${id}`);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`/reserveren/${id}/done`);
    });

    it("ophalen en 'betalen' zijn het daarna eens: betaald", async () => {
      const id = await betaaldZonderWebhook();

      const get = await request(t.http).get(`/api/reservering/${id}`);
      expect(get.body.openstaandBedrag).toBe(0);

      const betalen = await request(t.http).post(`/api/reservering/${id}/newPayment`);
      expect(betalen.body).toEqual({});
    });
  });
});
