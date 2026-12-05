import request from "supertest";
import { Reservering, Voorstelling } from "../../src/entities/index.js";
import { EntityRepository } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/mysql";
import faker from "community-faker";
import {
  REFUNDABLE,
  NON_REFUNDABLE,
  VOLWASSENE,
  KIND,
  VRIJKAART,
  createVoorstelling,
} from "./createVoorstelling.js";
import { createReservering, updateReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { createTestApp, TestApp } from "../testApp.js";
import nodemailerMock from "nodemailer-mock";
import { formatMoney } from "../../src/helpers/money.js";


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
    // ===============================================================================================
    it("should completely refund if set to 0", async () => {
      const uitvoeringId = voorstelling.uitvoeringen[REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "noshow",
        email: "noshow@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const reserveringId = res.reservering.body.id;

      nodemailerMock.mock.reset();

      // zet aantal op 0
      res = await request(app.http)
        .put("/api/reservering/" + reserveringId)
        .send({
          id: reserveringId,
          uitvoering: uitvoeringId,
          tickets: [
            {
              prijs: voorstelling.prijzen[VOLWASSENE],
              aantal: 0,
            },
          ],
        });

      let sentMail = nodemailerMock.mock.getSentMail();
      res = await request(app.http).get(
        `/api/reservering/${reserveringId}?include[]=logs&include[]=tickets`
      );

      expect(res.status).toBe(404);
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a020,00 teruggestort voor /))
      ).toBeTruthy();
    });

    it("should refund 1 ticket ", async () => {
      const uitvoeringId = voorstelling.uitvoeringen[REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "noshow",
        email: "noshow@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const reserveringId1 = res.reservering.body.id;

      nodemailerMock.mock.reset();

      // zet aantal op 1
      res = await request(app.http)
        .put("/api/reservering/" + reserveringId1)
        .send({
          id: reserveringId1,
          uitvoering: uitvoeringId,
          tickets: [
            {
              prijs: voorstelling.prijzen[VOLWASSENE],
              aantal: 1,
            },
          ],
        });

      let sentMail = nodemailerMock.mock.getSentMail();
      expect(res.body.aantal).toBe(1);
      expect(res.body.bedrag).toBe(10);
      expect(sentMail.find((m) => m.subject.match(/Je kaart voor /))).toBeTruthy();
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a010,00 teruggestort voor /))
      ).toBeTruthy();
    });

    it("should not refund vrijkaartje ", async () => {
      const uitvoeringId = voorstelling.uitvoeringen[REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "friend",
        email: "friend@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VRIJKAART],
            aantal: 2,
          },
        ],
      });

      const reserveringId1 = res.reservering.body.id;

      nodemailerMock.mock.reset();

      // zet aantal op 1
      res = await request(app.http)
        .put("/api/reservering/" + reserveringId1)
        .send({
          id: reserveringId1,
          uitvoering: uitvoeringId,
          tickets: [
            {
              prijs: voorstelling.prijzen[VRIJKAART],
              aantal: 1,
            },
          ],
        });

      let sentMail = nodemailerMock.mock.getSentMail();
      expect(res.body.aantal).toBe(1);
      expect(res.body.bedrag).toBe(0);
      expect(
        sentMail.find((m) => m.subject.match(/Je kaart voor /))
      ).toBeTruthy();
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a010,00 teruggestort voor /))
      ).not.toBeTruthy();
    });

    // ===============================================================================================
    it("should completely refund if deleted", async () => {
      const uitvoeringId = voorstelling.uitvoeringen[REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "noshow",
        email: "noshow@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const reserveringId1 = res.reservering.body.id;

      nodemailerMock.mock.reset();

      res = await request(app.http).del("/api/reservering/" + reserveringId1);

      let sentMail = nodemailerMock.mock.getSentMail();
      // expect(
      //   sentMail.find((m) => m.subject.match(/Gewijzigde bestelling/))
      // ).toBeTruthy();
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a020,00 teruggestort voor /))
      ).toBeTruthy();
    });

    // ===============================================================================================

    it("should partly refund", async () => {
      /*
      1) reserveer 2 volwassen kaarten
      2) wijzig 1 kaart van volwassen naar kind
        - € 2.50 refund
      */
      const uitvoeringId = voorstelling.uitvoeringen[REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "ouder",
        email: "ouder@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      nodemailerMock.mock.reset();
      const reserveringId = res.reservering.body.id;

      // wijzig prijs van 1 van de kaarten
      res = await updateReservering(request(app.http), {
        id: reserveringId,
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 1,
          },
        ],
      });

      res = await request(app.http).get(`/api/reservering/${reserveringId}`);

      let sentMail = nodemailerMock.mock.getSentMail();
      const diff =
        voorstelling.prijzen[VOLWASSENE].prijs -
        voorstelling.prijzen[KIND].prijs;
      expect(res.body.aantal).toBe(2);
      expect(res.body.bedrag).toBe(
        voorstelling.prijzen[VOLWASSENE].prijs +
          voorstelling.prijzen[KIND].prijs
      );
      expect(
        sentMail.find((m) => m.subject.match(/Je kaarten voor /))
      ).toBeTruthy();
      expect(
        sentMail.find((m) =>
          String(m.subject).includes(`${formatMoney(diff)} teruggestort voor `)
        )
      ).toBeTruthy();
    });

    // ===============================================================================================

    it("should not partly refund", async () => {
      /*
      1) reserveer 1 volwassen en 1 kind
      2) wijzig 1 kaart van kind naar volwassene
        - € 2.50 bijbetalen, geen refund van kind
      */
      const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;
      let res: any = await createReservering(request(app.http), {
        naam: "Test",
        email: "arjen.haayman+test@gmail.com",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 1,
          },
        ],
      });

      nodemailerMock.mock.reset();

      const reserveringId = res.reservering.body.id;
      // maak er 2 volwassenen van
      res = await updateReservering(request(app.http), {
        id: reserveringId,
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
          {
            prijs: voorstelling.prijzen[KIND],
            aantal: 0,
          },
        ],
      });

      let sentMail = nodemailerMock.mock.getSentMail();
      res = await request(app.http).get(
        `/api/reservering/${reserveringId}?include[]=logs&include[]=tickets`
      );

      const { tickets } = res.body;

      expect(tickets[VOLWASSENE].aantalTekoop).toBe(0);
      expect(tickets[KIND].aantalTekoop).toBe(0);
      expect(sentMail.length).toBe(1);

      expect(sentMail[0].html).toMatch(/2x volwassene/);
    });
  });

  // ===============================================================================================

  it("should buy own ticket back", async () => {
    /*
      1) reserveer 2 kaarten 
      2) zet 1 te koop
      3) zet reservering weer op 2 => tekoop = false, nieuwe mail met tickets
      */
    const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;
    let res: any = await createReservering(request(app.http), {
      naam: "Test",
      email: "arjen.haayman+test@gmail.com",
      uitvoering: voorstelling.uitvoeringen[NON_REFUNDABLE].id,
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

    const reserveringId = res.reservering.body.id;
    // zet 1 kaart te koop
    res = await updateReservering(request(app.http), {
      id: reserveringId,
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 1,
        },
      ],
    });

    nodemailerMock.mock.reset();

    // zet reservering weer op 2 => tekoop = false, nieuwe mail met tickets
    res = await updateReservering(request(app.http), {
      id: reserveringId,
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 2,
        },
      ],
    });

    let sentMail = nodemailerMock.mock.getSentMail();
    expect(sentMail[0].html).toMatch(/2x volwassene/);
  });

  it("should buy both tickets back", async () => {
    /*
      1) reserveer 1x volwassene en 1x kind
      2) zet allebei te koop
      3) koop beide weer terug
      */
    const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;
    let res: any = await createReservering(request(app.http), {
      naam: "Test",
      email: "arjen.haayman+test@gmail.com",
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 1,
        },
        {
          prijs: voorstelling.prijzen[KIND],
          aantal: 1,
        },
        {
          prijs: voorstelling.prijzen[VRIJKAART],
          aantal: 0,
        },
      ],
    });
    const reserveringId = res.reservering.body.id;
    // zet beide kaarten te koop
    res = await updateReservering(request(app.http), {
      id: reserveringId,
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 0,
        },
        {
          prijs: voorstelling.prijzen[KIND],
          aantal: 0,
        },
      ],
    });

    nodemailerMock.mock.reset();

    // zet reservering weer op 2 => tekoop = false, nieuwe mail met tickets
    res = await updateReservering(request(app.http), {
      id: reserveringId,
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 1,
        },
        {
          prijs: voorstelling.prijzen[KIND],
          aantal: 1,
        },
      ],
    });

    res = await request(app.http).get(`/api/reservering/${reserveringId}`);

    const { tickets } = res.body;

    expect(tickets[VOLWASSENE].aantalTekoop).toBe(0);
    expect(tickets[KIND].aantalTekoop).toBe(0);

    let sentMail = nodemailerMock.mock.getSentMail();
    expect(sentMail[0].html).toMatch(/1x volwassene/);
    expect(sentMail[0].html).toMatch(/1x kind/);
    expect(sentMail[0].html).not.toMatch(/waarvan \d+ te koop/); // in de kaartregels
  });

  it("don't refund unpaid tickets", async () => {
    /*
        -------------------------------
      p1 2x laatste voorstelling, betaling mislukt
      p2 1x laatste voorstelling: wachtlijst
      p1 verwijdert kaarten => p2 van wachtlijst
      */

    // stap 1: koop en betaal kaarten
    let res: any = await createReservering(
      request(app.http),
      {
        naam: faker.name.findName(),
        email: faker.internet.email(),
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      },
      "expired"
    );
    const reserveringId = res.reservering.body.id;

    // ga op de wachtlijst staan
    await createReservering(request(app.http), {
      naam: faker.name.findName(),
      email: faker.internet.email(),
      uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 1,
        },
      ],
    });

    nodemailerMock.mock.reset(); // not interested in these mails

    // geef 1 kaartje vrij
    res = await updateReservering(request(app.http), {
      id: reserveringId,
      uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
      tickets: [
        {
          prijs: voorstelling.prijzen[VOLWASSENE],
          aantal: 0,
        },
      ],
    });
    const sentMail = nodemailerMock.mock.getSentMail();
    expect(sentMail.find((m) => m.subject.match(/teruggestort/))).toBeFalsy();
    expect(
      sentMail.find((m) => m.subject.match(/Er is plek: je kaarten voor /))
    ).toBeTruthy();
  });
});
