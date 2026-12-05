import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";
import { inTransaction } from "../src/common/transaction.js";
import { Voorstelling } from "../src/entities/Voorstelling.js";

let app: TestApp;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  await app.em.getConnection().execute("delete from voorstellingen");
  app.queues.reset();
});

describe("Mollie-webhook", () => {
  it("zet de betaling op de queue en antwoordt meteen, ook als verwerken mislukt", async () => {
    const res = await request(app.http).post("/api/payment/bank/onbekende-reservering").send({ id: "tr_123" });

    expect(res.status).toBe(200);
    expect(res.text).toBe("OK");
    expect(app.queues.jobsFor("paymentReceived")).toEqual([
      expect.objectContaining({ data: { reservering_id: "onbekende-reservering", payment_id: "tr_123" } }),
    ]);
    // de verwerking faalt (reservering bestaat niet); in productie zonder retries (UnrecoverableError)
    expect(app.queues.failed()).toHaveLength(1);
    expect(app.queues.failed()[0].error.name).toBe("UnrecoverableError");
  });

  it("geeft 400 zonder payment id", async () => {
    const res = await request(app.http).post("/api/payment/bank/x").send({});
    expect(res.status).toBe(400);
    expect(app.queues.jobs).toHaveLength(0);
  });
});

describe("inTransaction", () => {
  const nieuweVoorstelling = { title: "t", description: "d" } as any;

  it("voert afterCommit pas uit na een geslaagde commit", async () => {
    const volgorde: string[] = [];
    await inTransaction(app.em, async (em, afterCommit) => {
      em.create(Voorstelling, nieuweVoorstelling);
      afterCommit(async () => {
        // de data is dan al zichtbaar voor anderen (bv. een worker)
        const aantal = await app.em.fork().count(Voorstelling, {}, { filters: false });
        volgorde.push(`afterCommit ziet ${aantal}`);
      });
      volgorde.push("werk");
    });
    expect(volgorde).toEqual(["werk", "afterCommit ziet 1"]);
  });

  it("voert afterCommit niet uit bij een rollback", async () => {
    let uitgevoerd = false;
    await expect(
      inTransaction(app.em, async (em, afterCommit) => {
        em.create(Voorstelling, nieuweVoorstelling);
        await em.flush();
        afterCommit(() => (uitgevoerd = true));
        throw new Error("mislukt");
      }),
    ).rejects.toThrow("mislukt");

    expect(uitgevoerd).toBe(false);
    expect(await app.em.fork().count(Voorstelling, {}, { filters: false })).toBe(0);
  });
});

describe("nep-queues: handmatig", () => {
  it("houdt jobs vast tot drain(), ook vervolgjobs", async () => {
    app.queues.handmatig();
    const res = await request(app.http).post("/api/payment/bank/onbekend").send({ id: "tr_1" });
    expect(res.status).toBe(200);

    // vlak na de request: wel aangemaakt, nog niet verwerkt
    expect(app.queues.wachtend().map((j) => j.queue)).toEqual(["paymentReceived"]);
    expect(app.queues.failed()).toHaveLength(0);

    await app.queues.drain();
    expect(app.queues.wachtend()).toHaveLength(0);
    expect(app.queues.failed()).toHaveLength(1);
  });
});
