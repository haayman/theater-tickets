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
import { format } from "date-fns";
import { nl } from "date-fns/locale";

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

/** de berichten in het logboek van een reservering, oudste eerst */
async function logberichten(id: string) {
  const rows = await app.em
    .getConnection()
    .execute("select message from logs where reservering_id = ? order by id", [id]);
  return rows.map((row: { message: string }) => row.message);
}

describe("betalingen verwerken", () => {
  it("een herhaalde webhook doet niets meer", async () => {
    const { reservering: res } = await createReservering(request(app.http), reservering());
    const id = res.body.id;
    const paymentId = res.body.payments[0].payment_id;
    expect(app.queues.jobsFor("verwerkTekoop")).toHaveLength(1);
    const mailsNaEerste = onderwerpen().length;

    // Mollie stuurt dezelfde webhook nog eens (retry, of na een refund)
    const webhook = await request(app.http).post(`/api/payment/bank/${id}`).send({ id: paymentId });
    expect(webhook.status).toBe(200);

    expect(app.queues.jobsFor("verwerkTekoop")).toHaveLength(1);
    expect(onderwerpen()).toHaveLength(mailsNaEerste);
  });

  describe("in het logboek", () => {
    it("staat een betaalde betaling in het Nederlands", async () => {
      const { reservering: res } = await createReservering(request(app.http), reservering(), "paid");
      // 2 volwassenen à €10
      expect(await logberichten(res.body.id)).toContain("Betaald: 2x volwassenen: €\u00a020,00");
    });

    it("staat een verlopen betaling in het Nederlands", async () => {
      const { reservering: res } = await createReservering(request(app.http), reservering(), "expired");
      expect(await logberichten(res.body.id)).toContain("Betaling verlopen: 2x volwassenen: €\u00a020,00");
    });
  });

  describe("de mail met de kaarten", () => {
    /** de html van de mail met de kaarten (onderwerp "Je kaarten voor …") */
    const kaartenmail = () => nodemailerMock.mock.getSentMail().find((mail) => /Je kaarten/.test(String(mail.subject)))?.html;

    it("noemt de datum voluit, zonder de extra tekst van de uitvoering", async () => {
      await createReservering(request(app.http), reservering(), "paid");
      const aanvang = voorstelling.uitvoeringen[REFUNDABLE].aanvang;
      // bij de voorstelling met het jaartal, in de voorbeeldregel van de inbox met de tijd
      expect(kaartenmail()).toContain(format(aanvang, "EEEE d MMMM yyyy", { locale: nl }));
      expect(kaartenmail()).toContain(format(aanvang, "EEEE d MMMM 'om' HH:mm", { locale: nl }));
    });

    it("toont bedragen in het Nederlands", async () => {
      await createReservering(request(app.http), reservering(), "paid");
      // 2 volwassenen à €10, met een vaste spatie na het euroteken
      expect(kaartenmail()).toContain("2x volwassenen: €\u00a020,00");
    });

    it("heeft het onderwerp als titel (tabblad van de online versie, sommige mailprogramma's)", async () => {
      await createReservering(request(app.http), reservering(), "paid");
      expect(kaartenmail()).toMatch(/<title>[^<]*Je kaarten[^<]*<\/title>/);
    });

    it("heeft de opmaak ook in style-attributen, voor Gmail en Outlook; het <style>-blok blijft voor mobiel", async () => {
      await createReservering(request(app.http), reservering(), "paid");
      const html = kaartenmail();
      expect(html).toMatch(/<a [^>]*style="[^"]*color:/);
      expect(html).toContain("<style>");
      expect(html).toContain("@media only screen and (max-width: 480px)");
    });
  });

  describe("na een mislukte betaling", () => {
    async function verlopenBetaling() {
      const { reservering: res } = await createReservering(request(app.http), reservering(), "expired");
      mockPayment("open"); // klaar voor een eventuele nieuwe betaling bij Mollie
      return res.body.id as string;
    }

    it("bekijken maakt geen nieuwe betaling aan", async () => {
      const id = await verlopenBetaling();

      const res = await request(app.http).get(`/api/reservering/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.payments.map((p) => p.status)).toEqual(["expired"]);
      expect(res.body.status).toBe("expired"); // zodat 'done' naar 'mislukt' gaat
    });

    it("de mail 'al betaald?' linkt naar 'done': die controleert de betaling bij Mollie en gaat naar geslaagd of mislukt", async () => {
      const id = await verlopenBetaling();

      const mail = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "paymentFailure" });
      expect(mail.text).toContain(`/reserveren/${id}/done"`);
      expect(mail.text).not.toContain("/resend");
    });

    it("de betalingentabel in de mail: status in het Nederlands, bedragen met een komma", async () => {
      const id = await verlopenBetaling();

      const mail = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "paymentFailure" });
      expect(mail.text).toContain("Verlopen");
      expect(mail.text).not.toContain(">expired<");
      // de omschrijving van de betaling: 2 volwassenen à €10
      expect(mail.text).toContain("2x volwassenen: €\u00a020,00");
      expect(mail.text).not.toContain("€20.00");
    });

    it("'betalen' maakt een nieuwe betaling aan", async () => {
      const id = await verlopenBetaling();

      const betalen = await request(app.http).post(`/api/reservering/${id}/newPayment`);
      expect(betalen.body.paymentUrl).toBeDefined();
    });
  });

  describe("zonder webhook (bv. op localhost)", () => {
    async function betaaldZonderWebhook() {
      mockPayment("paid"); // bij Mollie betaald, maar de webhook komt nooit aan
      const res = await request(app.http).post("/api/reservering").send(reservering());
      expect(res.status).toBe(200);
      nodemailerMock.mock.reset();
      return res.body.id as string;
    }

    it("'opnieuw versturen' verwerkt eerst de betaling en stuurt de kaarten", async () => {
      const id = await betaaldZonderWebhook();

      const res = await request(app.http).get(`/api/reservering/${id}/resend`);
      expect(res.status).toBe(200);

      expect(onderwerpen()).toEqual(
        expect.arrayContaining([expect.stringMatching(/Je kaarten voor /)]),
      );
      expect(onderwerpen().some((s) => /herinnering|mislukt/i.test(s))).toBe(false);
    });

    it("terug van Mollie: door naar 'done'", async () => {
      const id = await betaaldZonderWebhook();

      const res = await request(app.http).get(`/api/payment/done/${id}`);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`/reserveren/${id}/done`);
    });

    it("ophalen en 'betalen' zijn het daarna eens: betaald", async () => {
      const id = await betaaldZonderWebhook();

      const get = await request(app.http).get(`/api/reservering/${id}`);
      expect(get.body.openstaandBedrag).toBe(0);

      const betalen = await request(app.http).post(`/api/reservering/${id}/newPayment`);
      expect(betalen.body).toEqual({});
    });
  });
});
