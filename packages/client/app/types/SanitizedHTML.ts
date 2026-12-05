import sanitizeHtml from "sanitize-html";
import type { Nominal } from "./Nominal";

/**
 * Opgeschoonde HTML: het enige wat in een v-html mag. Maak hem alleen via
 * `SanitizedHTML.from()`, zodat HTML van buiten (beheerder, server, bezoeker)
 * nooit ongezien in de pagina komt (XSS).
 */
export type SanitizedHTML = Nominal<string, "SanitizedHTML">;

/**
 * Standaard: tekstopmaak, lijsten, tabellen en links. Geen scripts, plaatjes,
 * formulieren, iframes, stijlen of event-attributen (onclick, onerror, …).
 * Andere tags worden weggelaten, hun tekst blijft staan.
 */
export const defaultSanitizeOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    // koppen en alinea's
    "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "div", "span", "blockquote", "pre",
    // tekstopmaak
    "b", "strong", "i", "em", "u", "s", "small", "sub", "sup", "mark", "code",
    // lijsten
    "ul", "ol", "li", "dl", "dt", "dd",
    // tabellen
    "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
    // links
    "a",
  ],
  allowedAttributes: {
    a: ["href", "name", "target", "rel"],
  },
  // relatieve links (/reserveren/…) mogen ook; javascript: en data: niet
  allowedSchemes: ["http", "https", "mailto", "tel"],
};

export const SanitizedHTML = {
  from(value: string | null | undefined, options: sanitizeHtml.IOptions = defaultSanitizeOptions): SanitizedHTML {
    return sanitizeHtml(value ?? "", options) as SanitizedHTML;
  },
};
