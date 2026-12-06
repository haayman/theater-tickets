/**
 * Herkennen dat de API niet bereikbaar is, in plaats van dat hij een fout geeft.
 *
 * Niet bereikbaar:
 * - geen antwoord (geen verbinding, verbinding geweigerd);
 * - 502, 503 of 504 van de reverse proxy (de API draait niet of reageert niet);
 * - een HTML-pagina in plaats van een antwoord van de API: het verzoek kwam bij
 *   iets anders terecht, bijvoorbeeld door een verkeerde proxy-instelling. De API
 *   zelf antwoordt altijd met JSON of platte tekst.
 */

const HTML_PAGE = /^\s*<(!doctype|html)/i;
const PROXY_STATUSES = [502, 503, 504];

export class ApiUnreachableError extends Error {
  constructor() {
    super("De kaartverkoop is op dit moment niet bereikbaar. Probeer het later opnieuw.");
    this.name = "ApiUnreachableError";
  }
}

/** een HTML-pagina in plaats van een antwoord van de API */
export function isHtmlPage(data: unknown): boolean {
  return typeof data === "string" && HTML_PAGE.test(data);
}

export function isApiUnreachable(error: unknown): boolean {
  if (error instanceof ApiUnreachableError) return true;
  if (!(error instanceof Error)) return false;
  const { status, data } = error as Error & { status?: number; data?: unknown };
  // FetchError van ofetch zonder status: er kwam helemaal geen antwoord
  if (error.name === "FetchError" && status === undefined) return true;
  return (status !== undefined && PROXY_STATUSES.includes(status)) || isHtmlPage(data);
}
