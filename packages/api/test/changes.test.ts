/**
 * Wijzigingen naar de frontend (Server-Sent Events, GET /api/events).
 *
 * De algemene stroom noemt alleen uitvoeringen en voorstellingen (openbare ids).
 * Een reservering-id is de toegangssleutel tot die reservering: wijzigingen
 * daaraan gaan alleen naar wie die reservering volgt (?reservering=<id>).
 *
 * Echt: de app, de database en de subscriber. Nep: Mollie en de queues (die
 * direct uitvoeren), zoals in de andere tests.
 */
import request from "supertest";
import type { AddressInfo } from "node:net";
import http from "node:http";
import { firstValueFrom, filter, take, toArray, timeout } from "rxjs";
import { createTestApp, type TestApp } from "./testApp.js";
import { createVoorstelling, NON_REFUNDABLE, REFUNDABLE, VOLWASSENE } from "./reservering/createVoorstelling.js";
import { createReservering } from "./reservering/createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./reservering/initialize.js";
import getAuthToken from "./getAuthToken.js";
import { ChangesService, type Change } from "../src/changes/changes.service.js";
import { Reservering, type Voorstelling } from "../src/entities/index.js";

let app: TestApp;
let voorstelling: Voorstelling;
let changes: ChangesService;

beforeAll(async () => {
  app = await createTestApp();
  await beforeAllReserveringen(app);
  voorstelling = await createVoorstelling(app.em);
  changes = app.get(ChangesService);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
});

afterAll(async () => {
  await app.close();
});

const uitvoeringId = () => voorstelling.uitvoeringen[REFUNDABLE].id;

function newReservering() {
  return {
    naam: "bezoeker",
    email: "bezoeker@mail.example",
    uitvoering: uitvoeringId(),
    tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
  };
}

/** alle wijzigingen die tijdens `action` op de stroom langskomen */
async function publishedDuring(action: () => Promise<unknown>, reservering?: string): Promise<Change[]> {
  const published: Change[] = [];
  const subscription = changes.stream(reservering).subscribe((change) => published.push(change));
  try {
    await action();
  } finally {
    subscription.unsubscribe();
  }
  return published;
}

describe("algemene stroom", () => {
  it("een nieuwe reservering meldt haar uitvoering", async () => {
    const published = await publishedDuring(() => createReservering(request(app.http), newReservering()));
    expect(published).toContainEqual({ type: "uitvoering", id: uitvoeringId() });
  });

  it("een reservering die naar een andere uitvoering verhuist, meldt beide uitvoeringen", async () => {
    // de trigger herberekent de vrije plaatsen van de oude én de nieuwe uitvoering
    const { reservering } = await createReservering(request(app.http), newReservering());
    const id = reservering.body.id as string;
    const otherUitvoering = voorstelling.uitvoeringen[NON_REFUNDABLE].id;
    const published = await publishedDuring(() =>
      request(app.http)
        .put(`/api/reservering/${id}`)
        .send({ ...newReservering(), id, uitvoering: otherUitvoering })
        .expect(200),
    );
    expect(published).toContainEqual({ type: "uitvoering", id: uitvoeringId() });
    expect(published).toContainEqual({ type: "uitvoering", id: otherUitvoering });
  });

  it("noemt nooit een reservering (het id is de toegangssleutel)", async () => {
    let id = "";
    const published = await publishedDuring(async () => {
      const { reservering } = await createReservering(request(app.http), newReservering());
      id = reservering.body.id;
    });
    expect(published.length).toBeGreaterThan(0);
    expect(JSON.stringify(published)).not.toContain(id);
    expect(published.map((change) => change.type)).not.toContain("reservering");
  });

  it("een gewijzigde voorstelling meldt die voorstelling", async () => {
    const current = await request(app.http)
      .get(`/api/voorstelling/${voorstelling.id}`)
      .query({ include: ["uitvoeringen", "prijzen"] });
    const published = await publishedDuring(() =>
      request(app.http)
        .put(`/api/voorstelling/${voorstelling.id}`)
        .set("Authorization", getAuthToken())
        .send({ ...current.body, description: "nieuwe omschrijving" })
        .expect(200),
    );
    expect(published).toContainEqual({ type: "voorstelling", id: voorstelling.id });
  });

  it("meldt niets als de transactie wordt teruggedraaid", async () => {
    const { reservering } = await createReservering(request(app.http), newReservering());
    const published = await publishedDuring(async () => {
      const em = app.em.fork();
      await em.begin();
      const stored = await em.findOneOrFail(Reservering, { id: reservering.body.id });
      stored.naam = "andere naam";
      await em.flush();
      await em.rollback();
    });
    expect(published).toEqual([]);
  });
});

describe("een reservering volgen", () => {
  it("wie de reservering volgt, hoort dat ze is gewijzigd", async () => {
    const { reservering } = await createReservering(request(app.http), newReservering(), "open");
    const id = reservering.body.id as string;
    const published = await publishedDuring(
      () => request(app.http).put(`/api/reservering/${id}`).send({ ...newReservering(), id, naam: "Anna" }),
      id,
    );
    expect(published).toContainEqual({ type: "reservering", id });
  });

  it("wie een andere reservering volgt, hoort er niets over", async () => {
    const { reservering } = await createReservering(request(app.http), newReservering(), "open");
    const id = reservering.body.id as string;
    const published = await publishedDuring(
      () => request(app.http).put(`/api/reservering/${id}`).send({ ...newReservering(), id, naam: "Anna" }),
      "een-andere-reservering",
    );
    expect(published.map((change) => change.type)).not.toContain("reservering");
  });
});

describe("GET /api/events", () => {
  /** open de stroom over echte HTTP en lever de ontvangen tekst, tot `enough` waar is */
  async function listen(path: string, enough: (text: string) => boolean, action: () => Promise<unknown>) {
    const server = app.http.listening ? app.http : app.http.listen(0);
    const { port } = server.address() as AddressInfo;
    return new Promise<{ headers: http.IncomingHttpHeaders; text: string }>((resolve, reject) => {
      const req = http.get({ port, path }, (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          text += chunk;
          if (enough(text)) {
            req.destroy();
            resolve({ headers: res.headers, text });
          }
        });
        action().catch(reject);
      });
      req.on("error", (error) => (error.message === "socket hang up" ? undefined : reject(error)));
      setTimeout(() => reject(new Error("geen melding binnen 5 s")), 5000);
    });
  }

  it("stuurt wijzigingen als Server-Sent Events", async () => {
    const { headers, text } = await listen(
      "/api/events",
      (text) => text.includes("event: uitvoering"),
      () => createReservering(request(app.http), newReservering()),
    );
    expect(headers["content-type"]).toContain("text/event-stream");
    expect(headers["x-accel-buffering"]).toBe("no"); // geen buffering in een reverse proxy
    expect(text).toContain(`data: ${JSON.stringify({ type: "uitvoering", id: uitvoeringId() })}`);
  });

  // de WordPress-plugin op de site van de organisatie (een ander domein) luistert ook mee;
  // zonder cookies, en er gaan alleen ids van uitvoeringen en voorstellingen over de lijn
  it("mag vanaf elke site worden gevolgd (CORS), zonder cookies", async () => {
    const { headers } = await listen("/api/events", (text) => text.includes("event: connected"), async () => undefined);
    expect(headers["access-control-allow-origin"]).toBe("*");
    expect(headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("de rest van de API blijft zonder CORS", async () => {
    const res = await request(app.http).get("/api/voorstelling").set("Origin", "https://theater.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("de stroom zelf", () => {
  it("begint met 'connected'", async () => {
    const first = await firstValueFrom(changes.events());
    expect(first.type).toBe("connected");
  });

  it("houdt de verbinding open met een ping", async () => {
    vi.useFakeTimers();
    try {
      const pings = firstValueFrom(
        changes.events().pipe(
          filter((message) => message.type === "ping"),
          take(1),
          toArray(),
          timeout({ first: 60_000 }),
        ),
      );
      await vi.advanceTimersByTimeAsync(30_000); // de ping komt elke 25 s
      expect(await pings).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
