/** overzicht van de queues op /api/queues: sessie-cookie van een admin of basic auth */
import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";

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

describe("bull-board via de beheerpagina (sessie-cookie)", () => {
  async function sessieCookie() {
    const res = await request(t.http).post("/api/auth/queues").set("Authorization", getAuthToken("admin"));
    expect(res.status).toBe(200);
    const cookie = [res.headers["set-cookie"]].flat().find((c: string) => c.startsWith("queues_token="));
    return cookie as string;
  }

  it("alleen een admin krijgt een sessie", async () => {
    expect((await request(t.http).post("/api/auth/queues")).status).toBe(401);
    expect(
      (await request(t.http).post("/api/auth/queues").set("Authorization", getAuthToken("speler"))).status,
    ).toBe(403);
  });

  it("de cookie is HttpOnly en geldt alleen voor /api/queues", async () => {
    const cookie = await sessieCookie();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/queues/);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it("met de cookie is het overzicht te openen", async () => {
    const cookie = (await sessieCookie()).split(";")[0];
    expect((await request(t.http).get("/api/queues").set("Cookie", cookie)).status).toBe(200);
    expect((await request(t.http).get("/api/queues/api/queues").set("Cookie", cookie)).status).toBe(200);
  });

  it("een gewoon inlogtoken als cookie is niet genoeg", async () => {
    const token = getAuthToken("admin").replace("Bearer ", "");
    const res = await request(t.http).get("/api/queues").set("Cookie", `queues_token=${token}`);
    expect(res.status).toBe(401);
  });
});
