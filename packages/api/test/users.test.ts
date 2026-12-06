import { EntityRepository } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/mysql";
import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import { User } from "../src/entities/User.js";
import { generatePassword } from "../src/helpers/password.js";
import getAuthToken from "./getAuthToken.js";
import faker from "community-faker";
import nodemailerMock from "nodemailer-mock";
import crypto from "node:crypto";

let authToken;
let em: EntityManager;
let userRepository: EntityRepository<User>;
let app: TestApp;

beforeAll(async () => {
  authToken = getAuthToken();
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  em = app.em.fork();
  userRepository = em.getRepository(User);
  const connection = em.getConnection();
  await connection.execute("delete from users");
  await em.flush();
});

describe("/api/user", () => {
  describe("/GET", () => {
    it("should return all users", async () => {
      try {
        const users: Partial<User>[] = [
          {
            username: "user1",
            name: faker.name.findName(),
            email: "user@plusleo.nl",
            password: generatePassword(),
            role: "speler",
          },
          {
            username: "user2",
            name: "User 2",
            email: "user2@plusleo.nl",
            password: generatePassword(),
            role: "speler",
          },
        ];
        for (const userData of users) {
          const user = userRepository.create(userData);
          em.persist(user);
        }
        await em.flush();
      } catch (ex) {
        console.log(ex);
      }
      const res = await request(app.http)
        .get("/api/user")
        .set("Authorization", authToken);
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(2);
      expect(res.body.some((u) => u.username === "user1")).toBeTruthy();
      expect(res.body.some((u) => u.username === "user2")).toBeTruthy();
      // het (gehashte) wachtwoord mag nooit naar buiten
      expect(res.body.every((u) => u.password === undefined)).toBeTruthy();
    });

    describe("/GET/id", () => {
      it("should return specific user", async () => {
        let user = userRepository.create({
          username: "user1",
          name: faker.name.findName(),
          email: "user@plusleo.nl",
          password: generatePassword(),
          role: "speler",
        });
        await em.persist(user).flush();

        const id = user.id;
        const res = await request(app.http)
          .get("/api/user/" + id)
          .set("Authorization", authToken);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(id);
      });

      it("should return 404 not found", async () => {
        const res = await request(app.http)
          .get("/api/user/0")
          .set("Authorization", authToken); // valid objectid
        expect(res.status).toBe(404);
      });
    });
  });
  describe("/POST", () => {
    // --------- validation errors -----

    it("should fail validation. name missing return 400", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          // name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          role: "speler",
        });
      expect(res.status).toBe(400);
    });
    it("should fail validation. username missing return 400", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          // username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          role: "speler",
        });
      expect(res.status).toBe(400);
    });

    it("should fail validation. email missing return 400", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          // email: faker.internet.email(),
          password: faker.internet.password(),
          role: "speler",
        });
      expect(res.status).toBe(400);
    });

    it("should fail validation. missing role. return 400", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          // role: "role",
        });
      expect(res.status).toBe(400);
    });

    it("should fail validation. invalid role. return 400", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          role: "role",
        });
      expect(res.status).toBe(400);
    });

    it("User already exists. return 400", async () => {
      await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          role: "speler",
        });
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          password: faker.internet.password(),
          role: "speler",
        });

      expect(res.status).toBe(400);
    });

    it("should successfully post", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({
          username: "user1",
          name: faker.name.findName(),
          email: faker.internet.email(),
          role: "speler",
        });
      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();

      const user = await userRepository.find({
        username: "user1",
      });
      expect(user).not.toBeNull();
    });
  });

  describe("wachtwoord: alleen de gebruiker zelf stelt het in", () => {
    beforeEach(() => nodemailerMock.mock.reset());

    /** het wachtwoord dat de gebruiker al heeft; bij elke run een ander, zodat er geen in de code staat */
    const OUD = generatePassword();

    /** gebruiker in de database, met wachtwoord OUD */
    async function bestaandeGebruiker(role: "admin" | "speler" = "speler") {
      const user = em.create(User, {
        username: "anna",
        name: "Anna",
        email: "anna@mail.example",
        password: OUD,
        role,
      });
      await em.persist(user).flush();
      return user;
    }

    /** sterk genoeg voor de minimale eis (zxcvbn-score 3); bij elke run een ander, zodat er geen in de code staat */
    const STERK = generatePassword();

    const wachtwoordKlopt = async (id: string, wachtwoord: string) =>
      (await app.em.fork().findOneOrFail(User, { id })).checkPassword(wachtwoord);

    it("een nieuwe gebruiker krijgt een mail met een link om zelf een wachtwoord in te stellen", async () => {
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({ username: "bert", name: "Bert", email: "bert@mail.example", role: "kassa" });
      expect(res.status).toBe(200);

      const [mail] = nodemailerMock.mock.getSentMail();
      expect(mail.to).toContain("bert@mail.example");
      expect(mail.html).toContain(`/forgotten/${res.body.id}/`);
      expect(mail.html).toContain("bert"); // de gebruikersnaam om mee in te loggen
    });

    it("een wachtwoord dat de beheerder bij het aanmaken meestuurt, wordt niet gebruikt", async () => {
      const doorBeheerder = generatePassword();
      const bert = { username: "bert", name: "Bert", email: "bert@mail.example", role: "kassa" };
      const res = await request(app.http)
        .post("/api/user/")
        .set("Authorization", authToken)
        .send({ ...bert, password: doorBeheerder });
      expect(res.status).toBe(200);
      expect(await wachtwoordKlopt(res.body.id, doorBeheerder)).toBe(false);
    });

    it("een beheerder kan het wachtwoord van een ander niet wijzigen", async () => {
      const anna = await bestaandeGebruiker();
      const res = await request(app.http)
        .put(`/api/user/${anna.id}`)
        .set("Authorization", authToken)
        .send({ password: generatePassword() });
      expect(res.status).toBe(403);
      expect(await wachtwoordKlopt(anna.id, OUD)).toBe(true);
    });

    it("een beheerder kan de rest wel wijzigen", async () => {
      const anna = await bestaandeGebruiker();
      const res = await request(app.http)
        .put(`/api/user/${anna.id}`)
        .set("Authorization", authToken)
        .send({ name: "Anna de Vries", role: "kassa" });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ name: "Anna de Vries", role: "kassa" });
    });

    it("een gebruiker kan zijn eigen wachtwoord wijzigen", async () => {
      const anna = await bestaandeGebruiker();
      const res = await request(app.http)
        .put(`/api/user/${anna.id}`)
        .set("Authorization", `Bearer ${anna.getAuthToken()}`)
        .send({ password: STERK });
      expect(res.status).toBe(200);
      expect(await wachtwoordKlopt(anna.id, STERK)).toBe(true);
    });

    it("een te zwak wachtwoord wordt geweigerd", async () => {
      const anna = await bestaandeGebruiker();
      const res = await request(app.http)
        .put(`/api/user/${anna.id}?token=${anna.getResetToken()}`)
        .send({ password: "anna1234" });
      expect(res.status).toBe(400);
      expect(await wachtwoordKlopt(anna.id, OUD)).toBe(true);
    });

    it("met de link uit de mail kan de gebruiker zijn wachtwoord instellen", async () => {
      const anna = await bestaandeGebruiker();
      const res = await request(app.http)
        .put(`/api/user/${anna.id}?token=${anna.getResetToken()}`)
        .send({ password: STERK });
      expect(res.status).toBe(200);
      expect(await wachtwoordKlopt(anna.id, STERK)).toBe(true);
    });
  });
});

describe("gegevens opvragen met de link uit de wachtwoord-vergeten-mail", () => {
  /** gebruiker in de database */
  async function createUser(username: string, role: "admin" | "speler" = "speler") {
    const user = em.create(User, {
      username,
      name: username,
      email: `${username}@mail.example`,
      password: generatePassword(),
      role,
    });
    await em.persist(user).flush();
    return user;
  }

  it("zonder inloggen, met de juiste hash, zie je je eigen gegevens", async () => {
    const anna = await createUser("anna");
    const res = await request(app.http).get(`/api/user/${anna.id}?token=${anna.getResetToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe("anna");
  });

  it("zonder inloggen en zonder hash krijg je 403", async () => {
    const anna = await createUser("anna");
    const res = await request(app.http).get(`/api/user/${anna.id}`);
    expect(res.status).toBe(403);
  });

  it("met de hash van een ander krijg je 403", async () => {
    const anna = await createUser("anna");
    const bert = await createUser("bert");
    const res = await request(app.http).get(`/api/user/${anna.id}?token=${bert.getResetToken()}`);
    expect(res.status).toBe(403);
  });

  it("een ingelogde speler ziet de gegevens van een ander niet", async () => {
    const anna = await createUser("anna");
    const bert = await createUser("bert");
    const res = await request(app.http)
      .get(`/api/user/${anna.id}`)
      .set("Authorization", `Bearer ${bert.getAuthToken()}`);
    expect(res.status).toBe(403);
  });
});

describe("gebruiker verwijderen", () => {
  it("een beheerder verwijdert een gebruiker", async () => {
    const anna = em.create(User, {
      username: "anna",
      name: "Anna",
      email: "anna@mail.example",
      password: generatePassword(),
      role: "speler",
    });
    await em.persist(anna).flush();

    const res = await request(app.http).delete(`/api/user/${anna.id}`).set("Authorization", authToken);

    expect(res.status).toBe(200);
    expect(await app.em.fork().findOne(User, { id: anna.id })).toBeNull();
  });

  it("een onbekende gebruiker geeft 404", async () => {
    const res = await request(app.http)
      .delete("/api/user/00000000-0000-0000-0000-000000000000")
      .set("Authorization", authToken);
    expect(res.status).toBe(404);
  });

  it("een speler kan geen gebruikers verwijderen", async () => {
    const res = await request(app.http)
      .delete("/api/user/00000000-0000-0000-0000-000000000000")
      .set("Authorization", getAuthToken("speler"));
    expect(res.status).toBe(403);
  });
});

const MINUUT = 60 * 1000;
const UUR = 60 * MINUUT;
const DAG = 24 * UUR;

describe("de link om een wachtwoord in te stellen", () => {
  /** sterk genoeg voor de minimale eis (zxcvbn-score 3); bij elke run een ander, zodat er geen in de code staat */
  const STERK = generatePassword();

  async function bestaandeGebruiker() {
    const user = em.create(User, {
      username: "anna",
      name: "Anna",
      email: "anna@mail.example",
      password: generatePassword(),
      role: "admin",
    });
    await em.persist(user).flush();
    return user;
  }

  it("is niet uit te rekenen uit id en e-mailadres", async () => {
    const anna = await bestaandeGebruiker();
    // de oude link: sha1(id + e-mail), zonder geheim
    const uitgerekend = crypto.createHash("sha1").update(anna.id).update(anna.email).digest("hex");

    const res = await request(app.http).put(`/api/user/${anna.id}?token=${uitgerekend}`).send({ password: STERK });

    expect(res.status).toBe(403);
  });

  it("werkt maar één keer: na het instellen van een wachtwoord is hij ongeldig", async () => {
    const anna = await bestaandeGebruiker();
    const token = anna.getResetToken();
    await request(app.http).put(`/api/user/${anna.id}?token=${token}`).send({ password: STERK }).expect(200);

    const res = await request(app.http).put(`/api/user/${anna.id}?token=${token}`).send({ password: `${STERK}-2` });

    expect(res.status).toBe(403);
  });

  it("met een aangepaste verlooptijd werkt hij niet", async () => {
    const anna = await bestaandeGebruiker();
    const [, signature] = anna.getResetToken().split(".");
    const langer = `${Date.now() + 365 * DAG}.${signature}`;

    const res = await request(app.http).get(`/api/user/${anna.id}?token=${langer}`);

    expect(res.status).toBe(403);
  });

  describe("verloopt", () => {
    afterEach(() => vi.useRealTimers());

    /** de echte tijd bij het begin van de test: later() rekent daarvandaan */
    let begin: number;
    beforeEach(() => {
      begin = Date.now();
    });

    /** doet alsof het `ms` later is dan het begin van de test (alleen de klok, timers lopen gewoon) */
    function later(ms: number) {
      vi.useFakeTimers({ toFake: ["Date"], now: begin + ms });
    }

    it("de link uit 'wachtwoord vergeten' na een uur", async () => {
      const anna = await bestaandeGebruiker();
      const token = anna.getResetToken();
      later(UUR + MINUUT);

      const res = await request(app.http).get(`/api/user/${anna.id}?token=${token}`);

      expect(res.status).toBe(403);
      expect(res.text).toMatch(/verlopen/);
    });

    it("de link uit 'wachtwoord vergeten' werkt binnen het uur", async () => {
      const anna = await bestaandeGebruiker();
      const token = anna.getResetToken();
      later(UUR - MINUUT);

      const res = await request(app.http).get(`/api/user/${anna.id}?token=${token}`);

      expect(res.status).toBe(200);
    });

    it("de link uit de welkomstmail werkt na zes dagen nog, na een week niet meer", async () => {
      const anna = await bestaandeGebruiker();
      const token = anna.getWelcomeLink().split("/").pop();

      later(6 * DAG);
      expect((await request(app.http).get(`/api/user/${anna.id}?token=${token}`)).status).toBe(200);

      later(7 * DAG + MINUUT);
      expect((await request(app.http).get(`/api/user/${anna.id}?token=${token}`)).status).toBe(403);
    });
  });
});
