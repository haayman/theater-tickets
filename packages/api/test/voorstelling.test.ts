import { EntityRepository } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/mysql";
import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import { Voorstelling } from "../src/entities/Voorstelling.js";
import { Reservering } from "../src/entities/Reservering.js";
import getAuthToken from "./getAuthToken.js";

let authToken;
let em: EntityManager;
let voorstellingRepository: EntityRepository<Voorstelling>;
let app: TestApp;

beforeAll(async () => {
  app = await createTestApp();
  authToken = getAuthToken();
});

beforeEach(async () => {
  em = app.em.fork();
  voorstellingRepository = em.getRepository(Voorstelling);
  const connection = em.getConnection();
  await connection.execute("delete from voorstellingen");
  await em.flush();
});

afterAll(async () => {
  await app.close();
});

describe("/api/voorstelling", () => {
  describe("/GET", () => {
    it("should return all voorstellingen", async () => {
      try {
        const voorstellingen = [
          {
            title: "title1",
            description: "Description 1",
            active: true,
            url: "https://plusleo.nl/",
            locatie: "locatie 1",
            opmerkingen: "opmerkingen1",
            prijzen: [],
            uitvoeringen: [],
          },
          {
            title: "title2",
            description: "Description 2",
            active: true,
            url: "https://plusleo.nl/",
            locatie: "locatie 2",
            opmerkingen: "opmerkingen2",
            prijzen: [],
            uitvoeringen: [],
          },
        ];
        for (const data of voorstellingen) {
          const voorstelling = voorstellingRepository.create(data);
          em.persist(voorstelling);
        }
        await em.flush();
      } catch (ex) {
        console.log(ex);
        throw ex;
      }
      const res = await request(app.http).get("/api/voorstelling");
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(2);
      expect(res.body.some((u) => u.title === "title1")).toBeTruthy();
      expect(res.body.some((u) => u.title === "title2")).toBeTruthy();
    });

    describe("/GET/id", () => {
      it("should return specific voorstelling", async () => {
        let voorstelling = voorstellingRepository.create({
          title: "title1",
          description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [],
          uitvoeringen: [],
        });
        await em.persist(voorstelling).flush();

        const id = voorstelling.id;
        const res = await request(app.http).get("/api/voorstelling/" + id);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(id);
      });

      it("should return 404 not found", async () => {
        const res = await request(app.http).get("/api/voorstelling/0");
        expect(res.status).toBe(404);
      });
    });
  });

  describe("/POST", () => {
    // --------- validation errors -----

    it("should fail. No Access. return 401", async () => {
      const res = await request(app.http).post("/api/voorstelling/").send({
        title: "title1",
        description: "Description 1",
        active: true,
        url: "https://plusleo.nl/",
        locatie: "locatie 1",
        opmerkingen: "opmerkingen1",
        prijzen: [],
        uitvoeringen: [],
      });
      expect(res.status).toBe(401);
    });

    it("should fail. Speler has no access. return 403", async () => {
      const speler = getAuthToken("speler");
      const res = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", speler)
        .send({
          title: "title1",
          description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [],
          uitvoeringen: [],
        });
      expect(res.status).toBe(403);
    });

    it("should fail validation. missing description. return 400", async () => {
      const res = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "title1",
          // description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [],
          uitvoeringen: [],
        });
      expect(res.status).toBe(400);
    });

    it("should fail validation. missing prijs.description. return 400", async () => {
      const res = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "title1",
          description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [
            {
              // description: "volwassenen",
              prijs: 10,
            },
          ],
          uitvoeringen: [],
        });
      expect(res.status).toBe(400);
    });

    it("should fail validation. uitvoering.aantal_plaatsen<1. return 400", async () => {
      const res = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "title1",
          description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [],
          uitvoeringen: [
            {
              aanvang: new Date(2018, 1, 1),
              deur_open: new Date(2018, 1, 1),
              aantal_plaatsen: -1,
            },
          ],
        });
      expect(res.status).toBe(400);
    });

    it("should successfully post", async () => {
      const res = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "title1",
          description: "Description 1",
          active: true,
          url: "https://plusleo.nl/",
          locatie: "locatie 1",
          opmerkingen: "opmerkingen1",
          prijzen: [
            {
              description: "volwassenen",
              prijs: 10,
            },
            {
              description: "kinderen",
              prijs: 7.5,
            },
          ],

          uitvoeringen: [
            {
              aanvang: new Date(2018, 1, 1),
              deur_open: new Date(2018, 1, 1),
              aantal_plaatsen: 20,
            },
          ],
        });
      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();

      const voorstelling = await voorstellingRepository.findOne(
        {
          title: "title1",
        },
        { populate: ["prijzen", "uitvoeringen"] }
      );
      expect(voorstelling).not.toBeNull();
      expect(voorstelling.prijzen.getItems().length).toBe(2);
      expect(
        voorstelling.prijzen.getItems().find((p) => p.description == "kinderen")
          .prijs
      ).toBe(7.5);
      expect(voorstelling.uitvoeringen.getItems()[0].vrije_plaatsen).toBe(20);
    });
  });

  describe("/PUT", () => {
    it("should update voorstelling, prijzen and uitvoeringen and process wachtlijst", async () => {
      const post = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "title1",
          description: "Description 1",
          active: true,
          prijzen: [{ description: "volwassenen", prijs: 10 }],
          uitvoeringen: [
            { aanvang: new Date(2030, 1, 1), deur_open: new Date(2030, 1, 1), aantal_plaatsen: 20 },
          ],
        });
      expect(post.status).toBe(200);
      app.queues.reset();

      // zoals de frontend: eerst ophalen (incl. berekende velden), dan aanpassen
      const voorstelling = (await request(app.http).get("/api/voorstelling/" + post.body.id)).body;
      voorstelling.title = "nieuwe titel";
      voorstelling.prijzen[0].prijs = 12.5;
      voorstelling.prijzen.push({ description: "kinderen", prijs: 5 });
      voorstelling.uitvoeringen[0].aantal_plaatsen = 30;

      const res = await request(app.http)
        .put("/api/voorstelling/" + voorstelling.id)
        .set("Authorization", authToken)
        .send(voorstelling);
      expect(res.status).toBe(200);

      const updated = await em.fork().findOneOrFail(
        Voorstelling,
        { id: voorstelling.id },
        { populate: ["prijzen", "uitvoeringen"] },
      );
      expect(updated.title).toBe("nieuwe titel");
      expect(updated.prijzen.getItems().map((p) => [p.description, p.prijs])).toEqual([
        ["volwassenen", 12.5],
        ["kinderen", 5],
      ]);
      expect(updated.uitvoeringen.getItems()[0].aantal_plaatsen).toBe(30);

      // er kunnen plaatsen vrijgekomen zijn: wachtlijst per uitvoering verwerken
      expect(app.queues.jobsFor("verwerkWachtlijst")).toEqual([
        expect.objectContaining({ data: voorstelling.uitvoeringen[0].id }),
      ]);
    });

    describe("prijzen/uitvoeringen weghalen", () => {
      let voorstelling: any;

      beforeEach(async () => {
        const post = await request(app.http)
          .post("/api/voorstelling/")
          .set("Authorization", authToken)
          .send({
            title: "title1",
            description: "Description 1",
            active: true,
            prijzen: [
              { description: "volwassenen", prijs: 10 },
              { description: "kinderen", prijs: 5 },
            ],
            uitvoeringen: [
              { aanvang: new Date(2030, 1, 1, 20), deur_open: new Date(2030, 1, 1, 19), aantal_plaatsen: 20 },
              { aanvang: new Date(2030, 1, 2, 20), deur_open: new Date(2030, 1, 2, 19), aantal_plaatsen: 20 },
            ],
          });
        voorstelling = (await request(app.http).get("/api/voorstelling/" + post.body.id)).body;

        // reservering op de eerste uitvoering, met een ticket voor de eerste prijs
        const fork = em.fork();
        fork.create(Reservering, {
          naam: "bezoeker",
          email: "bezoeker@mail.example",
          uitvoering: voorstelling.uitvoeringen[0].id,
          tickets: [{ prijs: voorstelling.prijzen[0].id }],
        } as any);
        await fork.flush();
      });

      const put = (data: any) =>
        request(app.http).put("/api/voorstelling/" + data.id).set("Authorization", authToken).send(data);

      it("weigert een uitvoering met reserveringen weg te halen", async () => {
        const res = await put({ ...voorstelling, uitvoeringen: [voorstelling.uitvoeringen[1]] });
        expect(res.status).toBe(400);
        expect(res.text).toMatch(/heeft nog 1 reservering$/);

        const fork = em.fork();
        expect(await fork.count(Reservering, {})).toBe(1);
      });

      it("weigert een prijs met tickets weg te halen", async () => {
        const res = await put({ ...voorstelling, prijzen: [voorstelling.prijzen[1]] });
        expect(res.status).toBe(400);
        expect(res.text).toBe("Prijs volwassenen wordt nog gebruikt door 1 ticket");
      });

      it("staat weghalen zonder reserveringen/tickets toe", async () => {
        const res = await put({
          ...voorstelling,
          prijzen: [voorstelling.prijzen[0]],
          uitvoeringen: [voorstelling.uitvoeringen[0]],
        });
        expect(res.status).toBe(200);

        const updated = await em.fork().findOneOrFail(
          Voorstelling,
          { id: voorstelling.id },
          { populate: ["prijzen", "uitvoeringen"] },
        );
        expect(updated.prijzen.getItems().map((p) => p.description)).toEqual(["volwassenen"]);
        expect(updated.uitvoeringen.getItems().map((u) => u.id)).toEqual([voorstelling.uitvoeringen[0].id]);
      });
    });

    it("should return 403 for non-admin", async () => {
      const res = await request(app.http)
        .put("/api/voorstelling/1")
        .set("Authorization", getAuthToken("speler"))
        .send({});
      expect(res.status).toBe(403);
    });
  });

  describe("/DELETE", () => {
    it("should delete voorstelling, also when not active", async () => {
      const voorstelling = voorstellingRepository.create({
        title: "inactief",
        description: "niet actief",
        active: false,
      } as any);
      await em.persist(voorstelling).flush();

      const res = await request(app.http)
        .delete("/api/voorstelling/" + voorstelling.id)
        .set("Authorization", authToken);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: "OK" });

      const found = await em.fork().findOne(Voorstelling, { id: voorstelling.id }, { filters: false });
      expect(found).toBeNull();
    });

    it("weigert een voorstelling met reserveringen te verwijderen", async () => {
      const post = await request(app.http)
        .post("/api/voorstelling/")
        .set("Authorization", authToken)
        .send({
          title: "Met publiek",
          description: "Er zijn al kaarten besteld",
          active: true,
          prijzen: [{ description: "volwassenen", prijs: 10 }],
          uitvoeringen: [
            { aanvang: new Date(2030, 1, 1, 20), deur_open: new Date(2030, 1, 1, 19), aantal_plaatsen: 20 },
          ],
        });
      const voorstelling = (await request(app.http).get("/api/voorstelling/" + post.body.id)).body;
      const fork = em.fork();
      fork.create(Reservering, {
        naam: "bezoeker",
        email: "bezoeker@mail.example",
        uitvoering: voorstelling.uitvoeringen[0].id,
        tickets: [{ prijs: voorstelling.prijzen[0].id }],
      } as any);
      await fork.flush();

      const res = await request(app.http)
        .delete("/api/voorstelling/" + voorstelling.id)
        .set("Authorization", authToken);
      expect(res.status).toBe(400);
      expect(res.text).toBe("Met publiek heeft nog 1 reservering");

      // alles is er nog
      const check = em.fork();
      expect(await check.findOne(Voorstelling, { id: voorstelling.id }, { filters: false })).not.toBeNull();
      expect(await check.count(Reservering, {})).toBe(1);
    });

    it("should return 404 when not found", async () => {
      const res = await request(app.http)
        .delete("/api/voorstelling/0")
        .set("Authorization", authToken);
      expect(res.status).toBe(404);
    });
  });
});
