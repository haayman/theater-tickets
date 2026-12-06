import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import { User } from "../src/entities/User.js";
import { createAdmin, CreateAdminError } from "../src/cli/create-admin.js";
import { generatePassword } from "../src/helpers/password.js";

let app: TestApp;

beforeAll(async () => {
  app = await createTestApp();
});

beforeEach(async () => {
  await app.em.fork().nativeDelete(User, {});
});

afterAll(async () => {
  await app.close();
});

const create = (data: { username: string; email: string; name?: string }) => createAdmin(app.em.fork(), data);

describe("beheerder aanmaken vanaf de commandoregel", () => {
  it("maakt een beheerder met een link om zelf een wachtwoord in te stellen", async () => {
    const { user, link } = await create({ username: "anna", email: "anna@mail.example", name: "Anna" });

    const stored = await app.em.fork().findOneOrFail(User, { id: user.id });
    expect(stored).toMatchObject({ username: "anna", name: "Anna", email: "anna@mail.example", role: "admin" });
    const token = link.split(`/forgotten/${user.id}/`)[1];
    expect(stored.checkResetToken(token)).toBe(true);
  });

  it("zonder naam wordt de gebruikersnaam de naam", async () => {
    const { user } = await create({ username: "anna", email: "anna@mail.example" });
    expect(user.name).toBe("anna");
  });

  it("met de link stelt de beheerder een wachtwoord in en kan dan inloggen", async () => {
    const { user, link } = await create({ username: "anna", email: "anna@mail.example" });
    const token = link.split("/").pop();
    // bij elke run een ander sterk wachtwoord, zodat er geen in de code staat
    const password = generatePassword();

    await request(app.http)
      .put(`/api/user/${user.id}?token=${token}`)
      .send({ password })
      .expect(200);

    const res = await request(app.http).post("/api/auth").send({ username: "anna", password });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it("een bestaande gebruikersnaam wordt geweigerd", async () => {
    await create({ username: "anna", email: "anna@mail.example" });
    await expect(create({ username: "anna", email: "ander@mail.example" })).rejects.toThrow(CreateAdminError);
  });

  it("een ongeldig e-mailadres wordt geweigerd", async () => {
    await expect(create({ username: "anna", email: "geen-adres" })).rejects.toThrow(CreateAdminError);
    expect(await app.em.fork().count(User)).toBe(0);
  });
});
