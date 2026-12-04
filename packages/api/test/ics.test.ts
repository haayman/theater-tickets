/**
 * "Zet in je agenda" zonder database: het .ics-bestand en de link naar Google
 * Agenda, met een nep-reservering (alleen de velden die de functies lezen).
 */
import { googleCalendarUrl, reserveringIcs } from "../src/helpers/ics.js";
import type { Reservering } from "../src/entities/Reservering.js";

const ticketUrl = "https://kaarten.example/reserveren/r1/details";

/** een voorstelling op 4 december 2027 om 20:00 Nederlandse tijd (19:00 UTC) */
function reservering({ title = "Lear niet", locatie = "<p>Landbouwschool</p><p>Diepenveen</p>" } = {}) {
  return {
    id: "r1",
    getTicketUrl: () => ticketUrl,
    uitvoering: { aanvang: new Date("2027-12-04T19:00:00Z"), voorstelling: { title, locatie } },
  } as unknown as Reservering;
}

/** de regels van het bestand, met teruggevouwen lange regels */
const unfold = (text: string) => text.replace(/\r\n /g, "").split("\r\n");

describe("het agenda-bestand (.ics)", () => {
  it("zet een backslash voor puntkomma's en komma's in de titel", () => {
    const lines = unfold(reserveringIcs(reservering({ title: "Ja; nee, misschien" })));
    expect(lines).toContain("SUMMARY:Ja\\; nee\\, misschien");
  });

  it("maakt van de locatie uit de editor platte tekst, een regel per alinea", () => {
    const lines = unfold(reserveringIcs(reservering()));
    expect(lines).toContain("LOCATION:Landbouwschool\\nDiepenveen");
  });
});

describe("de link naar Google Agenda", () => {
  it("opent een ingevulde afspraak: titel, twee uur vanaf de aanvang, locatie en de link naar de kaarten", () => {
    const url = new URL(googleCalendarUrl(reservering()));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Lear niet");
    expect(url.searchParams.get("dates")).toBe("20271204T190000Z/20271204T210000Z");
    expect(url.searchParams.get("location")).toBe("Landbouwschool, Diepenveen");
    expect(url.searchParams.get("details")).toBe(`Je kaarten: ${ticketUrl}`);
  });
});
