import request from "supertest";
import nodemailerMock from "nodemailer-mock";
import { createTestApp, type TestApp } from "./testApp.js";
import { User } from "../src/entities/User.js";
import { Voorstelling } from "../src/entities/Voorstelling.js";
import { Reservering } from "../src/entities/Reservering.js";

let app: TestApp;
let admin: User;
let adminToken: string;

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

beforeEach(async () => {
  const connection = app.em.getConnection();
  await connection.execute("delete from users");
  await connection.execute("delete from tickets");
  await connection.execute("delete from reserveringen");
  await connection.execute("delete from voorstellingen");
  nodemailerMock.mock.reset();

  const em = app.em.fork();
  admin = em.create(User, {
    username: "admin",
    name: "Beheerder",
    email: "admin@mail.example",
    password: "geheim",
    role: "admin",
  });
  await em.flush();
  adminToken = `Bearer ${admin.getAuthToken()}`;
});

describe("POST /api/user/forgotten", () => {
  it("stuurt een mail met een link om het wachtwoord te wijzigen", async () => {
    const res = await request(app.http).post("/api/user/forgotten").send({ username: "admin" });
    expect(res.status).toBe(200);
    expect(res.text).toBe("mail verstuurd");

    const [mail] = nodemailerMock.mock.getSentMail();
    expect(mail.subject).toMatch(/Wachtwoord vergeten/);
    expect(mail.to).toBe('"Beheerder" <admin@mail.example>');
    expect(mail.html).toContain(admin.getEditLink());
  });

  it("geeft 404 bij een onbekende gebruiker", async () => {
    const res = await request(app.http).post("/api/user/forgotten").send({ username: "onbekend" });
    expect(res.status).toBe(404);
    expect(nodemailerMock.mock.getSentMail()).toHaveLength(0);
  });
});

describe("POST /api/mail", () => {
  it("test: stuurt alleen naar de ingelogde gebruiker en geeft de mail terug", async () => {
    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "Belangrijk", content: "Beste <%= naam %>,\nhet regent", test: true });

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/Beste Beheerder,<br\s*\/?>/);

    const mails = nodemailerMock.mock.getSentMail();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('"Beheerder" <admin@mail.example>');
    expect(mails[0].subject).toMatch(/Belangrijk/);
  });

  it("stuurt iedereen met een reservering voor de uitvoeringen een mail", async () => {
    const em = app.em.fork();
    const voorstelling = em.create(Voorstelling, {
      title: "title1",
      description: "d",
      prijzen: [{ description: "volwassenen", prijs: 10 }],
      uitvoeringen: [
        { aanvang: new Date(2030, 1, 1, 20), deur_open: new Date(2030, 1, 1, 19), aantal_plaatsen: 20 },
      ],
    } as any);
    await em.flush();
    const uitvoering = voorstelling.uitvoeringen.getItems()[0];
    for (const naam of ["Anna", "Bert"]) {
      em.create(Reservering, { naam, email: `${naam.toLowerCase()}@mail.example`, uitvoering } as any);
    }
    await em.flush();

    const res = await request(app.http)
      .post("/api/mail")
      .set("Authorization", adminToken)
      .send({ subject: "Aanvang later", content: "Beste <%= naam %>", uitvoeringIds: [uitvoering.id] });

    expect(res.status).toBe(200);
    expect(res.text).toBe("2 mails verzonden");
    const to = nodemailerMock.mock.getSentMail().map((m) => m.to).sort();
    expect(to).toEqual(['"Anna" <anna@mail.example>', '"Bert" <bert@mail.example>']);
  });

  it("is alleen voor beheerders", async () => {
    const res = await request(app.http).post("/api/mail").send({ subject: "x", content: "y", test: true });
    expect(res.status).toBe(401);
  });
});
