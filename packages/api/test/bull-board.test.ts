/** overzicht van de queues op /api/queues, met de sessie-cookie van een admin */
import request from "supertest";
import { createTestApp, type TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";


let app: TestApp;

beforeAll(async () => {
  // bull-board hoort bij de echte queues
  app = await createTestApp({ echteQueues: true });
});

afterAll(async () => {
  await app.close();
});


describe("bull-board", () => {
  it("is zonder sessie niet te openen", async () => {
    expect((await request(app.http).get("/api/queues")).status).toBe(401);
  });

  async function sessieCookie() {
    const res = await request(app.http).post("/api/auth/queues").set("Authorization", getAuthToken("admin"));
    expect(res.status).toBe(200);
    const cookie = [res.headers["set-cookie"]].flat().find((c: string) => c.startsWith("queues_token="));
    return cookie as string;
  }

  it("alleen een admin krijgt een sessie", async () => {
    expect((await request(app.http).post("/api/auth/queues")).status).toBe(401);
    expect(
      (await request(app.http).post("/api/auth/queues").set("Authorization", getAuthToken("speler"))).status,
    ).toBe(403);
  });

  it("de cookie is HttpOnly en geldt alleen voor /api/queues", async () => {
    const cookie = await sessieCookie();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/queues/);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  // bull-board is middleware van een module, geen controller: ook daar de headers van helmet
  it("de pagina mag alleen in de eigen site getoond worden en alleen eigen scripts laden", async () => {
    const cookie = (await sessieCookie()).split(";")[0];
    const res = await request(app.http).get("/api/queues").set("Cookie", cookie);
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(res.headers["content-security-policy"]).toContain("script-src 'self'");
  });

  // bull-board laadt zijn scripts relatief aan <base href="/api/queues/">; blokkeert
  // de CSP die tag, dan zoekt de browser ze op /api/static en blijft het bij "Loading"
  it("de browser mag de <base> van de pagina gebruiken, en de scripts staan daar", async () => {
    const cookie = (await sessieCookie()).split(";")[0];
    const res = await request(app.http).get("/api/queues").set("Cookie", cookie);
    expect(res.headers["content-security-policy"]).toContain("base-uri 'self'");

    const base = res.text.match(/<base href="([^"]+)"/)![1];
    const script = res.text.match(/<script defer src="([^"]+)"/)![1];
    const { pathname } = new URL(script, new URL(base, "http://site.example"));
    const scriptRes = await request(app.http).get(pathname).set("Cookie", cookie);
    expect(scriptRes.status).toBe(200);
    expect(scriptRes.headers["content-type"]).toContain("javascript");
  });

  it("met de cookie is het overzicht te openen", async () => {
    const cookie = (await sessieCookie()).split(";")[0];
    expect((await request(app.http).get("/api/queues").set("Cookie", cookie)).status).toBe(200);
    expect((await request(app.http).get("/api/queues/api/queues").set("Cookie", cookie)).status).toBe(200);
  });

  it("een gewoon inlogtoken als cookie is niet genoeg", async () => {
    const token = getAuthToken("admin").replace("Bearer ", "");
    const res = await request(app.http).get("/api/queues").set("Cookie", `queues_token=${token}`);
    expect(res.status).toBe(401);
  });
});
