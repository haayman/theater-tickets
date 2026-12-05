import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";
import jwt from "jsonwebtoken";
import config from "config";
import { User } from "../src/entities/User.js";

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

describe("inloggen en wie ben ik", () => {
  const PASSWORD = "test-login-passphrase";
  let user: User;

  beforeAll(async () => {
    const em = app.em.fork();
    await em.nativeDelete(User, { username: "inlogtest" });
    user = em.create(User, {
      username: "inlogtest",
      name: "Inlog Test",
      email: "inlogtest@mail.example",
      password: PASSWORD,
      role: "kassa",
    });
    await em.persist(user).flush();
  });

  afterAll(async () => {
    await app.em.fork().nativeDelete(User, { username: "inlogtest" });
  });

  const login = (username: string, password: string) =>
    request(app.http).post("/api/auth").send({ username, password });

  const whoAmI = (token?: string) => {
    const req = request(app.http).get("/api/auth/me");
    return token ? req.set("Authorization", `Bearer ${token}`) : req;
  };

  /** token zoals de API het maakt, maar met een zelfgekozen tijdstip of sleutel */
  const tokenFor = (timestamp: Date, key = config.get<string>("jwtPrivateKey")) =>
    jwt.sign({ id: user.id, role: user.role, timestamp }, key);

  it("met de juiste gebruikersnaam en het juiste wachtwoord ben je ingelogd", async () => {
    const res = await login("inlogtest", PASSWORD);
    expect(res.status).toBe(200);

    const me = await whoAmI(res.body.token);
    expect(me.body).toMatchObject({ loggedIn: true, error: null, user: { username: "inlogtest" } });
  });

  it.each([
    { situatie: "een verkeerd wachtwoord", username: "inlogtest", password: "wrong" },
    { situatie: "een onbekende gebruiker", username: "bestaat-niet", password: PASSWORD },
  ])("met $situatie krijg je 401 zonder token", async ({ username, password }) => {
    const res = await login(username, password);
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  it("zonder token ben je niet ingelogd, zonder foutmelding", async () => {
    const res = await whoAmI();
    expect(res.body).toMatchObject({ loggedIn: false, error: null, token: null });
  });

  it("een geldig token geeft een nieuw token terug", async () => {
    const res = await whoAmI(tokenFor(new Date()));
    expect(res.body.loggedIn).toBe(true);
    expect(jwt.decode(res.body.token)).toMatchObject({ id: user.id });
  });

  it("een token van meer dan een uur oud is verlopen", async () => {
    const ruimEenUurGeleden = new Date(Date.now() - 61 * 60 * 1000);
    const res = await whoAmI(tokenFor(ruimEenUurGeleden));
    expect(res.body).toMatchObject({ loggedIn: false, error: "token expired", token: null });
  });

  it("een token met een andere sleutel wordt niet geaccepteerd", async () => {
    const res = await whoAmI(tokenFor(new Date(), "een-andere-sleutel"));
    expect(res.body).toMatchObject({ loggedIn: false, token: null });
    expect(res.body.error).toBeTruthy();
  });
});
