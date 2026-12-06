import { ApiUnreachableError, isApiUnreachable } from "./apiError";

/**
 * De melding van de API uit een fout van ofetch/useAPI: de API stuurt platte
 * tekst ("Deze link is verlopen of ongeldig") of JSON met `message`. Anders de foutmelding zelf.
 * Is de API niet bereikbaar, dan een melding daarover (zie apiError).
 */
export function parseError(error: unknown): string {
  if (isApiUnreachable(error)) return new ApiUnreachableError().message;
  const { data, message } = (error ?? {}) as { data?: unknown; message?: string };
  if (typeof data === "string" && data) return data;
  if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
    return data.message;
  }
  return message ?? String(error);
}
