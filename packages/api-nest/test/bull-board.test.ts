/** overzicht van de queues op /api/queues, achter basic auth */
import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";

// vóór het laden van de config (en dus van de app)
vi.hoisted(() => {
  process.env.BULLBOARD_USER = "beheer";
  process.env.BULLBOARD_PASSWORD = "geheim";
});

let t: TestApp;

beforeAll(async () => {
  // bull-board hoort bij de echte queues
  t = await createTestApp({ echteQueues: true });
});

afterAll(async () => {
  await t.close();
});

describe("bull-board", () => {
  it("vraagt om naam en wachtwoord", async () => {
    const res = await request(t.http).get("/api/queues");
    expect(res.status).toBe(401);
    expect(res.headers["www-authenticate"]).toMatch(/^Basic/);
  });

  it("weigert een verkeerd wachtwoord", async () => {
    const res = await request(t.http).get("/api/queues").auth("beheer", "fout");
    expect(res.status).toBe(401);
  });

  it("toont alle queues", async () => {
    const page = await request(t.http).get("/api/queues").auth("beheer", "geheim");
    expect(page.status).toBe(200);

    const api = await request(t.http).get("/api/queues/api/queues").auth("beheer", "geheim");
    expect(api.status).toBe(200);
    const namen = api.body.queues.map((q: { name: string }) => q.name);
    expect(namen).toEqual(expect.arrayContaining(["mail", "paymentReceived", "verwerkRefunds"]));
  });
});
