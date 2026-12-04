/**
 * "Zet in je agenda": een iCalendar-bestand (RFC 5545) met de voorstelling van
 * een reservering. Apple Agenda en Outlook openen het direct; voor Google
 * Agenda is er een link die een ingevulde afspraak opent.
 */
import { addHours } from "date-fns";
import type { Reservering } from "../entities/Reservering.js";

/** er is geen eindtijd bekend: reken met twee uur */
const DURATION_HOURS = 2;

/** tijd in UTC: 20271204T190000Z */
const icalTime = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** tekst veilig in een waarde: \ ; , en regeleinden krijgen een backslash */
const escapeText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** html (locatie uit de editor) als platte tekst, met een regel per alinea of <br> */
const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/p>\s*<p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();

/** regels langer dan 75 bytes worden gevouwen: verder op de volgende regel, na een spatie */
function fold(line: string) {
  const parts: string[] = [];
  let current = "";
  for (const character of line) {
    const limit = parts.length === 0 ? 75 : 74; // een vervolgregel begint met een spatie
    if (Buffer.byteLength(current + character) > limit) {
      parts.push(current);
      current = "";
    }
    current += character;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function reserveringIcs(reservering: Reservering, now = new Date()) {
  const { uitvoering } = reservering;
  const { voorstelling } = uitvoering;
  const ticketUrl = reservering.getTicketUrl();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//theater-tickets//kaarten//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${reservering.id}@theater-tickets`,
    `DTSTAMP:${icalTime(now)}`,
    `DTSTART:${icalTime(uitvoering.aanvang)}`,
    `DTEND:${icalTime(addHours(uitvoering.aanvang, DURATION_HOURS))}`,
    `SUMMARY:${escapeText(voorstelling.title)}`,
    ...(voorstelling.locatie ? [`LOCATION:${escapeText(plainText(voorstelling.locatie))}`] : []),
    `DESCRIPTION:${escapeText(`Je kaarten: ${ticketUrl}`)}`,
    `URL:${ticketUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google Agenda kent geen .ics-link: deze link opent een ingevulde nieuwe afspraak */
export function googleCalendarUrl(reservering: Reservering) {
  const { uitvoering } = reservering;
  const { voorstelling } = uitvoering;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: voorstelling.title,
    dates: `${icalTime(uitvoering.aanvang)}/${icalTime(addHours(uitvoering.aanvang, DURATION_HOURS))}`,
    details: `Je kaarten: ${reservering.getTicketUrl()}`,
  });
  if (voorstelling.locatie) {
    params.set("location", plainText(voorstelling.locatie).replace(/\n/g, ", "));
  }
  return `https://calendar.google.com/calendar/render?${params}`;
}
