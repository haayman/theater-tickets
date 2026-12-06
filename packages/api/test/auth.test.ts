import crypto from "node:crypto";
import request from "supertest";
import bcrypt from "bcryptjs";
import { createTestApp, TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";
import jwt from "jsonwebtoken";
import config from "config";
import { User } from "../src/entities/User.js";
import { generatePassword } from "../src/helpers/password.js";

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

const MINUUT = 60 * 1000;
const DAG = 24 * 60 * MINUUT;

describe("inloggen en sessies", () => {
  // bij elke run een ander wachtwoord, zodat er geen in de code staat
  const PASSWORD = generatePassword();
  let user: User;

  beforeEach(async () => {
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

  afterEach(() => vi.useRealTimers());

  /** de echte tijd bij het begin van de test: later() rekent daarvandaan */
  let begin: number;
  beforeEach(() => {
    begin = Date.now();
  });

  afterAll(async () => {
    await app.em.fork().nativeDelete(User, { username: "inlogtest" });
  });

  /** een browser: bewaart de cookies tussen de verzoeken */
  const browser = () => request.agent(app.http);

  const login = (agent = browser(), username = "inlogtest", password = PASSWORD) =>
    agent.post("/api/auth").send({ username, password });

  const refresh = (agent: ReturnType<typeof browser>) => agent.post("/api/auth/refresh");

  const whoAmI = (token: string) => request(app.http).get("/api/auth/me").set("Authorization", `Bearer ${token}`);

  /** doet alsof het `ms` later is dan het begin van de test (alleen de klok, timers lopen gewoon) */
  function later(ms: number) {
    vi.useFakeTimers({ toFake: ["Date"], now: begin + ms });
  }

  describe("inloggen", () => {
    it("met de juiste gebruikersnaam en het juiste wachtwoord krijg je een token en de gebruiker", async () => {
      const res = await login();
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ username: "inlogtest", role: "kassa" });

      const me = await whoAmI(res.body.token);
      expect(me.body).toMatchObject({ loggedIn: true, user: { username: "inlogtest" } });
    });

    it.each([
      { situatie: "een verkeerd wachtwoord", username: "inlogtest", juistWachtwoord: false },
      { situatie: "een onbekende gebruiker", username: "bestaat-niet", juistWachtwoord: true },
    ])("met $situatie krijg je 401, zonder token en zonder sessie", async ({ username, juistWachtwoord }) => {
      const res = await login(browser(), username, juistWachtwoord ? PASSWORD : generatePassword());
      expect(res.status).toBe(401);
      expect(res.body.token).toBeUndefined();
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("de sessie-cookie is niet leesbaar voor JavaScript en gaat alleen naar /api/auth", async () => {
      const res = await login();
      const [cookie] = res.headers["set-cookie"] as unknown as string[];
      expect(cookie).toMatch(/^refresh_token=/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).toMatch(/Path=\/api\/auth/);
    });

    it("een oude hash met te weinig rondes wordt bij inloggen opnieuw berekend", async () => {
      // zoals vroeger: 4 rondes; de testconfig wil er 5
      await app.em.getConnection().execute("UPDATE users SET password = ? WHERE id = ?", [
        bcrypt.hashSync(PASSWORD, 4),
        user.id,
      ]);
      await login().expect(200);

      const opgeslagen = await app.em.fork().findOneOrFail(User, { id: user.id });
      expect(bcrypt.getRounds(opgeslagen.password)).toBe(5);
      expect(await opgeslagen.checkPassword(PASSWORD)).toBe(true);
    });
  });

  describe("het access-token", () => {
    it("verloopt na een kwartier", async () => {
      const { token } = (await login()).body;
      later(15 * MINUUT + 1000);

      const res = await request(app.http).get("/api/log").set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(401);
    });

    it("zonder token ben je niet ingelogd", async () => {
      const res = await request(app.http).get("/api/auth/me");
      expect(res.body).toMatchObject({ loggedIn: false, user: null });
    });

    it("een token met een andere sleutel wordt niet geaccepteerd", async () => {
      const vervalst = jwt.sign({ id: user.id, role: "admin", scope: "api" }, crypto.randomBytes(32).toString("hex"));
      const res = await request(app.http).get("/api/user").set("Authorization", `Bearer ${vervalst}`);
      expect(res.status).toBe(401);
    });

    // het queue-overzicht krijgt een eigen token (8 uur geldig); dat is geen toegang tot de API
    it("een token voor iets anders dan de API wordt niet geaccepteerd", async () => {
      const ander = jwt.sign({ id: user.id, role: "admin", scope: "queues" }, config.get<string>("jwtPrivateKey"));
      const res = await request(app.http).get("/api/user").set("Authorization", `Bearer ${ander}`);
      expect(res.status).toBe(401);
    });
  });

  describe("verversen met de sessie-cookie", () => {
    it("geeft een nieuw, werkend token", async () => {
      const agent = browser();
      await login(agent);

      const res = await refresh(agent);

      expect(res.status).toBe(200);
      expect((await whoAmI(res.body.token)).body.loggedIn).toBe(true);
    });

    it("werkt ook als het vorige token al verlopen is", async () => {
      const agent = browser();
      await login(agent);
      later(DAG);

      expect((await refresh(agent)).status).toBe(200);
    });

    it("zonder cookie krijg je 401", async () => {
      expect((await refresh(browser())).status).toBe(401);
    });

    it("met een onbekende cookie krijg je 401", async () => {
      const res = await request(app.http).post("/api/auth/refresh").set("Cookie", "refresh_token=verzonnen");
      expect(res.status).toBe(401);
    });

    it("met een kapotte cookie krijg je 401", async () => {
      const res = await request(app.http).post("/api/auth/refresh").set("Cookie", "refresh_token=%");
      expect(res.status).toBe(401);
    });

    it("geeft de huidige rol uit de database, niet die van bij het inloggen", async () => {
      const agent = browser();
      await login(agent);
      await app.em.getConnection().execute("UPDATE users SET role = 'admin' WHERE id = ?", [user.id]);

      const res = await refresh(agent);

      expect(res.body.user.role).toBe("admin");
      expect(jwt.decode(res.body.token)).toMatchObject({ role: "admin" });
    });

    it("een verwijderde gebruiker kan niet meer verversen", async () => {
      const agent = browser();
      await login(agent);
      await app.em.fork().nativeDelete(User, { id: user.id });

      expect((await refresh(agent)).status).toBe(401);
    });
  });

  describe("een sessie verloopt", () => {
    it("na een week zonder gebruik", async () => {
      const agent = browser();
      await login(agent);
      later(7 * DAG + MINUUT);

      expect((await refresh(agent)).status).toBe(401);
    });

    it("niet zolang hij gebruikt wordt: elk gebruik verlengt hem met een week", async () => {
      const agent = browser();
      await login(agent);
      later(6 * DAG);
      await refresh(agent).expect(200);
      later(12 * DAG);

      expect((await refresh(agent)).status).toBe(200);
    });

    it("na dertig dagen, ook als hij steeds gebruikt is", async () => {
      const agent = browser();
      await login(agent);
      for (const dag of [6, 12, 18, 24, 29]) {
        later(dag * DAG);
        await refresh(agent).expect(200);
      }
      later(30 * DAG + MINUUT);

      expect((await refresh(agent)).status).toBe(401);
    });
  });

  describe("uitloggen", () => {
    it("daarna werkt de sessie niet meer", async () => {
      const agent = browser();
      await login(agent);

      await agent.post("/api/auth/logout").expect(200);

      expect((await refresh(agent)).status).toBe(401);
    });

    it("andere sessies van dezelfde gebruiker blijven werken", async () => {
      const laptop = browser();
      const telefoon = browser();
      await login(laptop);
      await login(telefoon);

      await laptop.post("/api/auth/logout").expect(200);

      expect((await refresh(telefoon)).status).toBe(200);
    });
  });

  describe("na een nieuw wachtwoord", () => {
    const NIEUW = generatePassword();

    it("zijn de andere sessies beëindigd, maar blijft de gebruiker zelf ingelogd", async () => {
      const laptop = browser();
      const telefoon = browser();
      const { token } = (await login(laptop)).body;
      await login(telefoon);

      await laptop.put(`/api/user/${user.id}`).set("Authorization", `Bearer ${token}`).send({ password: NIEUW }).expect(200);

      expect((await refresh(telefoon)).status).toBe(401);
      expect((await refresh(laptop)).status).toBe(200);
    });

    it("via de link uit de mail zijn alle sessies beëindigd", async () => {
      const laptop = browser();
      await login(laptop);
      const fresh = await app.em.fork().findOneOrFail(User, { id: user.id });

      await request(app.http).put(`/api/user/${user.id}?token=${fresh.getResetToken()}`).send({ password: NIEUW }).expect(200);

      expect((await refresh(laptop)).status).toBe(401);
    });
  });
});
