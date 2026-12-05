/**
 * "Zet in je agenda": een .ics-bestand met de voorstelling van een reservering
 * (link in de mail met de kaarten). Agenda-apps lezen het formaat van RFC 5545.
 */
import request from "supertest";
import { createTestApp, type TestApp } from "../testApp.js";
import { createVoorstelling, REFUNDABLE, VOLWASSENE } from "./createVoorstelling.js";
import { createReservering } from "./createReservering.js";
import { beforeAllReserveringen, beforeEachReserveringen } from "./initialize.js";
import { getTicketUrl } from "../../src/helpers/urls.js";
import { Uitvoering, type Voorstelling } from "../../src/entities/index.js";

let app: TestApp;
let voorstelling: Voorstelling;

beforeAll(async () => {
  app = await createTestApp();
  await beforeAllReserveringen(app);
  voorstelling = await createVoorstelling(app.em);
});

beforeEach(async () => {
  await beforeEachReserveringen(app);
});

afterAll(async () => {
  await app.close();
});

/** een betaalde reservering van 2 volwassenen; geeft het id */
async function betaaldeReservering() {
  const { reservering } = await createReservering(
    request(app.http),
    {
      naam: "bezoeker",
      email: "bezoeker@mail.example",
      uitvoering: voorstelling.uitvoeringen[REFUNDABLE].id,
      tickets: [{ prijs: voorstelling.prijzen[VOLWASSENE], aantal: 2 }],
    },
    "paid",
  );
  return reservering.body.id as string;
}

/** tijd in UTC zoals in iCalendar: 20271204T190000Z */
const icalTime = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** de regels van het bestand, met teruggevouwen lange regels (RFC 5545: een regel die met een spatie begint hoort bij de vorige) */
const unfold = (text: string) => text.replace(/\r\n /g, "").split("\r\n");

describe("zet in je agenda (.ics)", () => {
  it("geeft een agenda-bestand met de voorstelling, de aanvang en een link naar de kaarten", async () => {
    const id = await betaaldeReservering();
    const res = await request(app.http).get(`/api/reservering/${id}/agenda.ics`);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/calendar/);
    const lines = unfold(res.text);
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain(`SUMMARY:${voorstelling.title}`);
    // de aanvang zoals opgeslagen (de database bewaart hele seconden)
    const uitvoering = await app.em.fork().findOneOrFail(Uitvoering, voorstelling.uitvoeringen[REFUNDABLE].id);
    expect(lines).toContain(`DTSTART:${icalTime(uitvoering.aanvang)}`);
    expect(lines).toContain(`URL:${getTicketUrl(id)}`);
    expect(lines.at(-2)).toBe("END:VCALENDAR"); // het bestand eindigt met een regeleinde
  });

  it("een onbekende reservering geeft 404", async () => {
    const res = await request(app.http).get("/api/reservering/00000000-0000-0000-0000-000000000000/agenda.ics");
    expect(res.status).toBe(404);
  });
});
