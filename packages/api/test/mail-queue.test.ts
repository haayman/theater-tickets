import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "./testApp.js";
import { createVoorstelling, REFUNDABLE, VRIJKAART } from "./reservering/createVoorstelling.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import { Log, Reservering, type Voorstelling } from "../src/entities/index.js";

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

/** reservering met een vrijkaartje (geen betaling nodig) */
async function reservering() {
  const em = app.em.fork();
  const r = em.create(Reservering, {
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
    tickets: [{ prijs: voorstelling.prijzen[VRIJKAART].id, saldo: 0, betaald: true }],
  } as any);
  await em.flush();
  return r.id;
}

const mailLogs = (id: string) => app.em.fork().find(Log, { reservering: id, message: { $like: "Mail %" } });

describe("mailqueue", () => {
  it("verstuurt via de queue en logt pas na het versturen", async () => {
    const id = await reservering();
    app.queues.handmatig();

    const res = await request(app.http).get(`/api/reservering/${id}/resend`);
    expect(res.status).toBe(200);

    // klaargezet, nog niet verstuurd
    expect(app.queues.wachtend().map((j) => j.queue)).toEqual(["mail"]);
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
    expect(await mailLogs(id)).toHaveLength(0);

    await app.queues.drain();
    const [mail] = nodemailerMock.mock.getSentMail();
    // één kaart: enkelvoud
    expect(mail.subject).toMatch(/Je kaart voor title1 op /);
    expect(mail.to).toBe('"bezoeker" <bezoeker@mail.example>');
    expect((await mailLogs(id)).map((l) => l.message)).toEqual([expect.stringMatching(/^Mail '.*' verzonden$/)]);
  });

  it("een mislukte verzending wordt een mislukte job (retry) zonder logregel", async () => {
    const id = await reservering();
    nodemailerMock.mock.setShouldFail(true);
    try {
      await request(app.http).get(`/api/reservering/${id}/resend`);
    } finally {
      nodemailerMock.mock.setShouldFail(false);
    }

    expect(app.queues.failed().map((j) => j.queue)).toEqual(["mail"]);
    expect(await mailLogs(id)).toHaveLength(0);
  });
});
