import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";

let spelerToken, adminToken;

let app: TestApp;

beforeAll(async () => {
  app = await createTestApp();
  adminToken = getAuthToken("admin");
  spelerToken = getAuthToken("speler");
});

afterAll(async () => {
  await app.close();
});

describe("auth middleware", () => {
  it("should return 401. no Authorization", async () => {
    const res = await request(app.http).get("/api/user");
    expect(res.status).toBe(401);
  });

  it("should return 403. wrong role", async () => {
    const res = await request(app.http)
      .get("/api/user")
      .set("Authorization", spelerToken);
    expect(res.status).toBe(403);
  });

  it("should return 200. access allowed", async () => {
    const res = await request(app.http)
      .get("/api/user")
      .set("Authorization", adminToken);
    expect(res.status).toBe(200);
  });
});
