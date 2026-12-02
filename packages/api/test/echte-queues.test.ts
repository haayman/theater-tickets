/**
 * End-to-end met echte BullMQ-queues en -workers (redis uit docker-compose.test.yml).
 * Controleert de koppeling queue → worker → processor die de nep-queues overslaan.
 */
import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { createTestApp, type TestApp } from "./testApp.js";
import { createVoorstelling, REFUNDABLE, VRIJKAART } from "./reservering/createVoorstelling.js";
import { QUEUE_NAMES } from "../src/queues/queue-names.js";
import type { Voorstelling } from "../src/entities/index.js";

let app: TestApp;
let voorstelling: Voorstelling;

const queue = (name: (typeof QUEUE_NAMES)[number]) => app.get<Queue>(getQueueToken(name) as any);

/** wacht tot `check` waar is (de workers draaien asynchroon) */
async function waitFor(check: () => Promise<boolean> | boolean, timeout = 10_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeout) throw new Error("timeout");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

beforeAll(async () => {
  app = await createTestApp({ echteQueues: true });
  // alleen de jobs opruimen (niet obliterate: dat wist ook de instellingen die de app
  // bij het opstarten zet, zoals de globale concurrency)
  for (const name of QUEUE_NAMES) {
    await queue(name).drain(true);
    for (const type of ["completed", "failed"] as const) {
      await queue(name).clean(0, 10_000, type);
    }
  }
  const connection = app.em.getConnection();
  await connection.execute("delete from tickets");
  await connection.execute("delete from reserveringen");
  await connection.execute("delete from voorstellingen");
  voorstelling = await createVoorstelling(app.em);
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  nodemailerMock.mock.reset();
});

describe("echte queues", () => {
  it("nieuwe reservering: worker verstuurt de kaarten", async () => {
    const res = await request(app.http)
      .post("/api/reservering")
      .send({
        naam: "bezoeker",
        email: "bezoeker@mail.example",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [{ prijs: voorstelling.prijzen[VRIJKAART], aantal: 1 }],
      });
    expect(res.status).toBe(200);

    await waitFor(() => nodemailerMock.mock.getSentMail().some((m) => /kaarten voor 1x/i.test(m.subject)));
    expect(await queue("reserveringCreated").getCompletedCount()).toBe(1);
  });

  it("webhook voor een onbekende reservering: job mislukt zonder retries", async () => {
    const res = await request(app.http).post("/api/payment/bank/bestaat-niet").send({ id: "tr_x" });
    expect(res.status).toBe(200);

    await waitFor(async () => (await queue("paymentReceived").getFailedCount()) === 1);
    const [job] = await queue("paymentReceived").getFailed();
    expect(job.failedReason).toBe("Reservering bestaat-niet niet gevonden");
    expect(job.attemptsMade).toBe(1); // UnrecoverableError: niet opnieuw geprobeerd
  });

  it("de queues die alles doorzoeken verwerken één job tegelijk", async () => {
    expect(await queue("verwerkRefunds").getGlobalConcurrency()).toBe(1);
    expect(await queue("reserveringCreated").getGlobalConcurrency()).toBeNull();
  });
});
