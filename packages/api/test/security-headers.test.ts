import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";

/**
 * Security headers van de API (src/common/security-headers.ts, helmet). Echt: de
 * app. Het queue-overzicht (HTML) staat in test/bull-board.test.ts.
 */

let app: TestApp;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

const voorstellingen = () => request(app.http).get("/api/voorstelling");

describe("security headers", () => {
  it("de browser raadt het type van een antwoord niet zelf", async () => {
    expect((await voorstellingen()).headers["x-content-type-options"]).toBe("nosniff");
  });

  it("alleen de eigen site mag pagina's van de API in een frame tonen", async () => {
    const res = await voorstellingen();
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("de browser gebruikt voortaan alleen https (HSTS)", async () => {
    expect((await voorstellingen()).headers["strict-transport-security"]).toMatch(/max-age=\d+/);
  });

  // de QR-code staat in de mails; een webmail in de browser laadt hem van een ander domein
  it("de QR-code mag op een ander domein getoond worden", async () => {
    expect((await voorstellingen()).headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  it("verraadt niet welke software de API is", async () => {
    expect((await voorstellingen()).headers["x-powered-by"]).toBeUndefined();
  });

  // de browser komt via de site (dezelfde origin) bij de API; een andere site mag
  // niets uitlezen
  it("geeft een andere site geen toegang (geen CORS)", async () => {
    const res = await voorstellingen().set("Origin", "https://andere-site.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("ook niet bij een preflight", async () => {
    const res = await request(app.http)
      .options("/api/reservering")
      .set("Origin", "https://andere-site.example")
      .set("Access-Control-Request-Method", "POST");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
