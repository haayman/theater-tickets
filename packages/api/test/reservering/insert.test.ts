import request from "supertest";
import { Reservering, Voorstelling } from "../../src/entities/index.js";
import { EntityRepository } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/mysql";
import {
  REFUNDABLE,
  NON_REFUNDABLE,
  VOLWASSENE,
  KIND,
  VRIJKAART,
  createVoorstelling,
} from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import { mockPayment } from "../mollie/mockPayment.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { createTestApp, TestApp } from "../testApp.js";
import nodemailerMock from "nodemailer-mock";


let em: EntityManager;
let reserveringRepository: EntityRepository<Reservering>;
let app: TestApp;

let voorstelling: Voorstelling;

beforeAll(async () => {
  app = await createTestApp();
  em = app.em;
  await beforeAllReserveringen(app);
  reserveringRepository = em.getRepository(Reservering);
  voorstelling = await createVoorstelling(em);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
});

afterAll(async () => {
  await app.close();
});

describe("/reservering", () => {
  describe("/post", () => {
    it("succesvolle reservering", async () => {
      const { reservering } = await createReservering(request(app.http), {
        naam: "Test",
        email: "arjen.haayman+test@gmail.com",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const sentMail = nodemailerMock.mock.getSentMail();
      expect(sentMail.length).toBe(1);
      // onderwerp: voorstelling en aanvang in gewone taal, bv. "Je kaarten voor title1 op zaterdag 4 december om 20:00"
      expect(sentMail[0].subject).toMatch(/Je kaarten voor title1 op \w+dag \d{1,2} \w+ om \d\d:\d\d$/);

      expect(app.queues.jobsFor("reserveringCreated")).toEqual([
        expect.objectContaining({ data: reservering.body.id }),
      ]);
    });

    it("not modify prijs", async () => {
      const newPrijs = { ...voorstelling.prijzen[VOLWASSENE] };
      newPrijs.prijs = 200;

      mockPayment("open");

      const res = await request(app.http)
        .post("/api/reservering")
        .send({
          naam: "Test",
          email: "arjen.haayman+test@gmail.com",
          uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
          tickets: [
            {
              prijs: newPrijs,
              aantal: 2,
            },
            {
              prijs: voorstelling.prijzen[KIND],
              aantal: 0,
            },
            {
              prijs: voorstelling.prijzen[VRIJKAART],
              aantal: 0,
            },
          ],
        });
      expect(res.body.openstaandBedrag).toBe(20);
    });

    it("should be wachtlijst", async () => {
      await createReservering(request(app.http), {
        naam: "Test",
        email: "arjen.haayman+test@gmail.com",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 0,
          },
          {
            prijs: voorstelling.prijzen[VRIJKAART],
            aantal: 0,
          },
        ],
      });
      nodemailerMock.mock.reset();

      const { reservering } = await createReservering(request(app.http), {
        naam: "Test",
        email: "arjen.haayman+test@gmail.com",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 0,
          },
          {
            prijs: voorstelling.prijzen[VRIJKAART],
            aantal: 0,
          },
        ],
      });
      expect(reservering.status).toBe(200);
      expect(reservering.body.id).toBeDefined();
      expect(reservering.body.openstaandBedrag).toBe(20);
      // expect(reservering.body.onbetaaldeTickets.length).toBe(3);
      expect(reservering.body.wachtlijst).toBe(true);

      const sentMail = nodemailerMock.mock.getSentMail();
      expect(sentMail.length).toBe(1);
      expect(sentMail[0].subject).toMatch(/wachtlijst/);
    });

    /**
     * should throw an error because 3 tickets will never be available
     */
    it("should not allow too many tickets", async () => {
      const reservering = await request(app.http).post("/api/reservering").send({
        naam: "Test",
        email: "arjen.haayman+test@gmail.com",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 3,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 0,
          },
          {
            prijs: voorstelling.prijzen[VRIJKAART],
            aantal: 0,
          },
        ],
      });
      expect(reservering.status).toBe(400);
      expect(reservering.text).toMatch(/maximaal 2 plaatsen/);
    });
  });
});
