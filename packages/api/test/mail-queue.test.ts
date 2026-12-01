import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "./testApp.js";
import { createVoorstelling, REFUNDABLE, VRIJKAART } from "./reservering/createVoorstelling.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import { Log, Reservering, type Voorstelling } from "../src/entities/index.js";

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

/** reservering met een vrijkaartje (geen betaling nodig) */
async function reservering() {
  const em = t.em.fork();
  const r = em.create(Reservering, {
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: voorstelling.prijzen[VRIJKAART].id, saldo: 0, betaald: true }],
  } as any);
  await em.flush();
  return r.id;
}

const mailLogs = (id: string) => t.em.fork().find(Log, { reservering: id, message: { $like: "Mail %" } });

describe("mailqueue", () => {
  it("verstuurt via de queue en logt pas na het versturen", async () => {
    const id = await reservering();
    t.queues.handmatig();

    const res = await request(t.http).get(`/api/reservering/${id}/resend`);
    expect(res.status).toBe(200);

    // klaargezet, nog niet verstuurd
    expect(t.queues.wachtend().map((j) => j.queue)).toEqual(["mail"]);
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
    expect(await mailLogs(id)).toHaveLength(0);

    await t.queues.drain();
    const [mail] = nodemailerMock.mock.getSentMail();
    expect(mail.subject).toMatch(/Kaarten voor 1x/);
    expect(mail.to).toBe('"bezoeker" <bezoeker@mail.example>');
    expect((await mailLogs(id)).map((l) => l.message)).toEqual([expect.stringMatching(/^Mail '.*' verzonden$/)]);
  });

  it("een mislukte verzending wordt een mislukte job (retry) zonder logregel", async () => {
    const id = await reservering();
    nodemailerMock.mock.setShouldFail(true);
    try {
      await request(t.http).get(`/api/reservering/${id}/resend`);
    } finally {
      nodemailerMock.mock.setShouldFail(false);
    }

    expect(t.queues.failed().map((j) => j.queue)).toEqual(["mail"]);
    expect(await mailLogs(id)).toHaveLength(0);
  });
});
