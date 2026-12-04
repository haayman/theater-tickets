/**
 * velden in een vrije mail (zie mail.controller.ts). De editor in het beheer
 * zet een veld in de inhoud als <span data-field="naam">Naam</span>; hier
 * wordt dat per reservering vervangen door de waarde. De inhoud zelf wordt
 * niet uitgevoerd (geen ejs).
 */
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import type { Reservering } from "../entities/Reservering.js";
import { fail } from "../common/exceptions.filter.js";

/**
 * positie en maat van een afbeelding, uit de editor (data-align, data-size).
 * Zonder positie: over de volle breedte; zonder maat: middel.
 */
type Layout = { align?: "left" | "right"; size?: "small" | "large" };

type MailField = {
  key: string;
  label: string;
  /** de waarde als html; undefined of leeg als de reservering hem niet heeft */
  html: (reservering: Reservering, layout: Layout) => string | undefined;
  /** kopje in het menu van de editor; de velden staan per groep bij elkaar, in deze volgorde */
  group: "Bezoeker" | "Links" | "Voorstelling" | "Uitvoering" | "Bestelling";
  /** image: de editor toont de afbeelding zelf, en je kunt hem positioneren */
  kind?: "image";
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** tekst uit de reservering, veilig in html */
const text = (value: (reservering: Reservering) => string | number | undefined) => (reservering: Reservering) => {
  const result = value(reservering);
  return result === undefined || result === "" ? undefined : escapeHtml(String(result));
};

const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const money = (value: (reservering: Reservering) => number | undefined) =>
  text((reservering) => {
    const amount = value(reservering);
    return amount === undefined ? undefined : euro.format(amount);
  });

/**
 * tekst met opmaak uit de editor van de voorstelling (beheerder), net als in
 * de kaartenmail. Het veld staat zelf in een alinea van de mail: alinea's
 * worden daarom regels. Oudere, gewone tekst: veilig, met regeleinden.
 */
const richText = (value: (reservering: Reservering) => string | undefined) => (reservering: Reservering) => {
  const result = value(reservering);
  if (!result) return undefined;
  if (!/<[a-z][\s\S]*>/i.test(result)) return escapeHtml(result).replace(/\r?\n/g, "<br>");
  return result
    .replace(/<\/p>\s*<p>/g, "<br>")
    .replace(/^\s*<p>|<\/p>\s*$/g, "");
};

/** breedte naast de tekst per maat */
const POSTER_WIDTHS = { small: "25%", medium: "40%", large: "60%" };

/** opmaak van de poster; align voor Outlook, float voor de rest */
function posterStyle({ align, size }: Layout) {
  if (!align) return 'style="display: block; width: 100%; height: auto"';
  const margin = align === "left" ? "0 16px 8px 0" : "0 0 8px 16px";
  const width = POSTER_WIDTHS[size ?? "medium"];
  return `align="${align}" style="float: ${align}; width: ${width}; height: auto; margin: ${margin}"`;
}

/** de poster: over de breedte van de mail, of links of rechts met de tekst ernaast */
function posterHtml(reservering: Reservering, layout: Layout) {
  const voorstelling = reservering.uitvoering?.voorstelling;
  if (!voorstelling?.poster) return undefined;
  const src = escapeHtml(voorstelling.poster);
  const alt = escapeHtml(voorstelling.title);
  return `<img src="${src}" alt="${alt}" ${posterStyle(layout)}>`;
}

/** een link naar de website, met het adres zonder https:// als tekst */
function websiteHtml(reservering: Reservering) {
  const url = reservering.uitvoering?.voorstelling?.url;
  if (!url) return undefined;
  const shown = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `<a href="${escapeHtml(url)}">${escapeHtml(shown)}</a>`;
}

/** een link met het label als tekst */
const linkField = (key: string, label: string, url: (reservering: Reservering) => string): MailField => ({
  key,
  label,
  group: "Links",
  html: (reservering) => `<a href="${escapeHtml(url(reservering))}">${escapeHtml(label)}</a>`,
});

export const MAIL_FIELDS: MailField[] = [
  { key: "naam", label: "Naam", group: "Bezoeker", html: text((reservering) => reservering.naam) },
  { key: "email", label: "E-mailadres", group: "Bezoeker", html: text((reservering) => reservering.email) },
  linkField("link_kaarten", "Kaarten bekijken", (reservering) => reservering.getTicketUrl()),
  linkField("link_wijzigen", "Bestelling wijzigen", (reservering) => reservering.getEditLink()),
  {
    key: "voorstelling",
    label: "Voorstelling",
    group: "Voorstelling",
    html: text((reservering) => reservering.uitvoering?.voorstelling?.title),
  },
  {
    key: "omschrijving",
    label: "Omschrijving",
    group: "Voorstelling",
    html: richText((reservering) => reservering.uitvoering?.voorstelling?.description),
  },
  { key: "afbeelding", label: "Afbeelding", group: "Voorstelling", html: posterHtml, kind: "image" },
  { key: "website", label: "Website", group: "Voorstelling", html: websiteHtml },
  {
    key: "locatie",
    label: "Locatie",
    group: "Voorstelling",
    html: richText((reservering) => reservering.uitvoering?.voorstelling?.locatie),
  },
  {
    key: "opmerkingen",
    label: "Opmerkingen bij de voorstelling",
    group: "Voorstelling",
    html: richText((reservering) => reservering.uitvoering?.voorstelling?.opmerkingen),
  },
  {
    key: "datum",
    label: "Datum en tijd",
    group: "Uitvoering",
    html: text((reservering) => {
      const aanvang = reservering.uitvoering?.aanvang;
      return aanvang && format(aanvang, "EEEE d MMMM yyyy 'om' HH:mm", { locale: nl });
    }),
  },
  {
    key: "deur_open",
    label: "Zaal open",
    group: "Uitvoering",
    html: text((reservering) => {
      const deurOpen = reservering.uitvoering?.deur_open;
      return deurOpen && format(deurOpen, "HH:mm");
    }),
  },
  {
    key: "extra_text",
    label: "Extra tekst bij de uitvoering",
    group: "Uitvoering",
    html: text((reservering) => reservering.uitvoering?.extra_text),
  },
  {
    key: "aantal",
    label: "Aantal kaarten",
    group: "Bestelling",
    html: text((reservering) => reservering.aantal),
  },
  { key: "bedrag", label: "Bedrag", group: "Bestelling", html: money((reservering) => reservering.bedrag) },
];

const FIELD_PATTERN = /<span\b([^>]*)\bdata-field="([^"]*)"([^>]*)>.*?<\/span>/gs;

/** positie en maat uit de attributen van het veld; onbekende waarden tellen niet */
function layoutOf(attributes: string): Layout {
  const align = attributes.match(/\bdata-align="([^"]*)"/)?.[1];
  const size = attributes.match(/\bdata-size="([^"]*)"/)?.[1];
  return {
    align: align === "left" || align === "right" ? align : undefined,
    size: size === "small" || size === "large" ? size : undefined,
  };
}

/** de velden in de inhoud ingevuld met de gegevens van de reservering; zonder waarde leeg */
export function fillFields(content: string, reservering: Reservering) {
  return content.replace(FIELD_PATTERN, (_match, before: string, key: string, after: string) => {
    const field = MAIL_FIELDS.find((candidate) => candidate.key === key);
    if (!field) fail(400, `Onbekend veld '${key}' in de inhoud`);
    return field.html(reservering, layoutOf(before + after)) ?? "";
  });
}

/** controleer vooraf (vóór er iets verstuurd is) dat alle velden bestaan */
export function checkFields(content: string) {
  for (const [, , key] of content.matchAll(FIELD_PATTERN)) {
    if (!MAIL_FIELDS.some((field) => field.key === key)) fail(400, `Onbekend veld '${key}' in de inhoud`);
  }
}
