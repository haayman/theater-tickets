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
import { createReservering, updateReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { createTestApp, TestApp } from "../testApp.js";
import nodemailerMock from "nodemailer-mock";
import config from "config";
import { format, subDays } from "date-fns";
import { nl } from "date-fns/locale";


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
    it("verwerk verkoop non refundable", async () => {
      /*
      WERKT WEL met de hand, niet met dit script

      1) r1: reserveer 2 kaarten laatste voorstelling
      2) r1: annuleer 2 kaarten
          - worden allebei te koop aangeboden
      3) r2: reserveer 1 kaart laatste voorstelling
         - € 10 teruggestort voor r1
         - r2 krijgt ticket
      4) r3: reserveer 1 kaart laatste voorstelling (andere uitvoering)
        -€10 teruggestort voor r1
        - r2 krijgt ticket
      */
      // over 10 dagen
      const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;

      let res = await createReservering(request(app.http), {
        naam: "verkoper",
        email: "verkoper@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const reserveringId1 = res.reservering.body.id;
      expect(res.reservering.body.wachtlijst).toBe(false);

      nodemailerMock.mock.reset();

      // geef 2 kaartjes vrij
      res = await updateReservering(request(app.http), {
        id: reserveringId1,
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 0,
          },
        ],
      });

      let sentMail = nodemailerMock.mock.getSentMail();
      expect(sentMail[0].subject).toMatch(/Je kaarten voor /);
      expect(sentMail[0].html).toMatch(/waarvan 2 te koop/);

      nodemailerMock.mock.reset();

      // nu koopt iemand een kaartje op dezelfde avond
      res = await createReservering(request(app.http), {
        naam: "koper1",
        email: "test2@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });

      sentMail = nodemailerMock.mock.getSentMail();
      // expect(sentMail.length).toBe(3);
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a010,00 teruggestort voor /))
      ).toBeTruthy();
      expect(sentMail.find((m) => m.subject.match(/1x/))).toBeTruthy();

      nodemailerMock.mock.reset();

      // nu koopt iemand een kaartje op een andere avond
      res = await createReservering(request(app.http), {
        naam: "koper2",
        email: "test3@mail.example",
        uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });

      sentMail = nodemailerMock.mock.getSentMail();
      expect(sentMail.length).toBe(3);
      expect(
        sentMail.find((m) => m.subject.match(/€\u00a010,00 teruggestort voor /))
      ).toBeTruthy();
      expect(sentMail.find((m) => m.subject.match(/1x/))).toBeTruthy();
    });

    it("meteen doorverkopen naar de wachtlijst", async () => {
      /*
      1) r1: reserveer 2 kaarten laatste voorstelling
      2) r2, r3: reserveert 1 kaart voor laatste voorstelling: wachtlijst
      3) r1: annuleer 2 kaarten
          - worden allebei te koop aangeboden
          - r2 en r3 krijgen uitnodiging om te betalen
      */
      // over 10 dagen
      const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;

      let res: any = await createReservering(request(app.http), {
        naam: "verkoper",
        email: "verkoper@mail.example",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 2,
          },
        ],
      });

      const reserveringId1 = res.reservering.body.id;
      expect(res.reservering.body.wachtlijst).toBe(false);

      res = await createReservering(request(app.http), {
        naam: "In wachtlijst",
        email: "koper1@gmail.com",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });
      expect(res.reservering.body.wachtlijst).toBe(true);
      const reserveringId2 = res.reservering.body.id;

      res = await createReservering(request(app.http), {
        naam: "In wachtlijst",
        email: "koper2@gmail.com",
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });
      const reserveringId3 = res.reservering.body.id;

      expect(res.reservering.body.wachtlijst).toBe(true);

      nodemailerMock.mock.reset();

      res = await request(app.http).del("/api/reservering/" + reserveringId1);

      let sentMail = nodemailerMock.mock.getSentMail();
      expect(sentMail.length).toBe(3);
      // twee mensen van de wachtlijst af
      expect(sentMail.filter((m) => m.subject.match(/Er is plek: je kaarten voor /)).length).toBe(2);

      res = await request(app.http).get("/api/reservering/" + reserveringId2);
      expect(res.body.openstaandBedrag).toBe(10);

      // betaal door zelfde bestellingen nog een keer te doen
      await updateReservering(request(app.http), {
        id: reserveringId2,
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });
      await updateReservering(request(app.http), {
        id: reserveringId3,
        uitvoering: uitvoeringId,
        tickets: [
          {
            prijs: voorstelling.prijzen[VOLWASSENE],
            aantal: 1,
          },
        ],
      });

      res = await request(app.http).get("/api/uitvoering/" + uitvoeringId);
      expect(res.body.wachtlijst).toBe(0);
      expect(res.body.te_koop).toBe(0);
      expect(res.body.aantal_plaatsen).toBe(2);
    });
  });

  it("should only refund sold amount", async () => {
    /*
        Verkoop alleen tickets als het bedrag daadwerkelijk verkocht is
        1. a: reserveer 2 volwassenen
        2. a: verkoop 1 volwassene
        3. b: koop 1 kind => geen kaarten verkocht (niet helemaal eerlijk, want dit wordt niet onthouden)
      */
    const uitvoeringId = voorstelling.uitvoeringen[NON_REFUNDABLE].id;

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

    // verkoop 1 volwassene
    res = await updateReservering(request(app.http), {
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

    await createReservering(request(app.http), {
      naam: "kind",
      email: "kind@mail.example",
      uitvoering: uitvoeringId,
      tickets: [
        {
          prijs: voorstelling.prijzen[KIND],
          aantal: 1,
        },
      ],
    });
    // expect(
    //   sentMail.find((m) => m.subject.match(/Gewijzigde bestelling/))
    // ).toBeTruthy();
    expect(
      sentMail.find((m) => m.subject.match(/€\u00a010,00 teruggestort voor /))
    ).toBeFalsy();

    res = await request(app.http).get("/api/uitvoering/" + uitvoeringId);
    expect(res.body.wachtlijst).toBe(0);

    // kaart is niet verkocht
    expect(res.body.te_koop).toBe(1);
  });
});

describe("de teksten van de mails", () => {
  /** een betaalde reservering voor de uitvoering zonder terugbetaling: annuleren = te koop zetten */
  async function verkoper(aantal = 2) {
    const { reservering } = await createReservering(request(app.http), {
      naam: "verkoper",
      email: "verkoper@mail.example",
      uitvoering: voorstelling.uitvoeringen[NON_REFUNDABLE].id,
      tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal }],
    });
    return reservering.body.id as string;
  }

  /** iemand anders koopt kaarten voor dezelfde avond: eerst gaan de kaarten die te koop staan */
  const koper = (aantal: number) =>
    createReservering(request(app.http), {
      naam: "koper",
      email: "koper@mail.example",
      uitvoering: voorstelling.uitvoeringen[NON_REFUNDABLE].id,
      tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal }],
    });

  const mail = (onderwerp: RegExp) =>
    nodemailerMock.mock.getSentMail().find((sent) => onderwerp.test(String(sent.subject)));

  it("annuleren zonder terugbetaling: de mail zegt dat de kaarten te koop staan en wat er dan gebeurt", async () => {
    const id = await verkoper();
    nodemailerMock.mock.reset();
    await request(app.http).delete(`/api/reservering/${id}`).expect(200);

    const html = String(mail(/Je kaarten voor .* staan te koop/)?.html);
    expect(html).toMatch(/je kaarten staan te koop/i);
    expect(html).toContain("krijg je je geld terug");
    expect(html).not.toContain("is gewijzigd");
  });

  it("alle kaarten verkocht: geen QR-code meer in de mail, wel dat het geld terugkomt", async () => {
    const id = await verkoper();
    await request(app.http).delete(`/api/reservering/${id}`).expect(200);
    nodemailerMock.mock.reset();
    await koper(2);

    const html = String(mail(/^.*Verkocht: 2x .* voor /)?.html);
    expect(html).toContain("krijg je terug");
    expect(html).not.toContain(`/api/reservering/${id}/qr`);
  });

  it("terugstorten: 'je krijgt … terug', niet 'het openstaande bedrag'", async () => {
    const id = await verkoper();
    await request(app.http).delete(`/api/reservering/${id}`).expect(200);
    nodemailerMock.mock.reset();
    await koper(2);

    const html = String(mail(/teruggestort/)?.html);
    expect(html).toMatch(/je krijgt €\u00a020,00 terug/i); // 2 kaarten × €10
    expect(html).not.toContain("openstaande");
  });

  it("op de wachtlijst: nog geen 'zet in je agenda'", async () => {
    const id = await verkoper();
    const res = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "wachtlijst" });
    expect(res.text).not.toContain("agenda.ics");
    expect(res.text).not.toContain("Google Agenda");
  });

  it("de onderwerpen noemen de voorstelling en de datum", async () => {
    const id = await verkoper();
    const reservering = await app.em.fork().findOneOrFail(Reservering, id, { populate: ["uitvoering.voorstelling"] });
    const uitvoering = reservering.uitvoering.description(); // "title1 op zaterdag … om 20:00"
    await request(app.http).delete(`/api/reservering/${id}`).expect(200);
    await koper(2);

    const onderwerpen = nodemailerMock.mock.getSentMail().map((sent) => String(sent.subject));
    expect(onderwerpen).toContainEqual(expect.stringContaining(`Je kaarten voor ${uitvoering} staan te koop`));
    expect(onderwerpen).toContainEqual(expect.stringContaining(`voor ${uitvoering}`));
  });

  /** een betaalde reservering van 2 kaarten voor deze uitvoering; geeft het id */
  async function bezoeker(uitvoering: number) {
    const { reservering } = await createReservering(request(app.http), {
      naam: "bezoeker",
      email: "bezoeker@mail.example",
      uitvoering: voorstelling.uitvoeringen[uitvoering].id,
      tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
    });
    return reservering.body.id as string;
  }

  it("ruim voor de voorstelling: tot wanneer annuleren geld terug oplevert", async () => {
    // over 60 dagen; geld terug tot meer dan teruggave_termijn (14) dagen ervoor
    const id = await bezoeker(REFUNDABLE);
    const reservering = await app.em.fork().findOneOrFail(Reservering, id, { populate: ["uitvoering"] });
    const uiterlijk = format(subDays(reservering.uitvoering.aanvang, config.get<number>("teruggave_termijn") + 1), "EEEE d MMMM", { locale: nl });

    const res = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "ticket" });
    expect(res.text).toContain(`Annuleer je uiterlijk ${uiterlijk}, dan krijg je je geld terug.`);
  });

  it("vlak voor de voorstelling: annuleren betekent te koop zetten", async () => {
    const id = await bezoeker(NON_REFUNDABLE); // over 10 dagen: binnen de termijn
    const res = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "ticket" });
    expect(res.text).toContain("Annuleer je, dan zetten we je kaarten te koop; je krijgt je geld terug zodra ze verkocht zijn.");
  });

  it("op de wachtlijst: geen uitleg over annuleren (er zijn nog geen kaarten)", async () => {
    const id = await bezoeker(REFUNDABLE);
    const res = await request(app.http).get(`/api/reservering/${id}/mail`).query({ template: "wachtlijst" });
    expect(res.text).not.toContain("Annuleer je");
  });
});

