/**
 * De melding van de API uit een fout van ofetch/useAPI: de API stuurt platte
 * tekst ("invalid hash") of JSON met `message`. Anders de foutmelding zelf.
 */
export function parseError(error: unknown): string {
  const { data, message } = (error ?? {}) as { data?: unknown; message?: string };
  if (typeof data === "string" && data) return data;
  if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
    return data.message;
  }
  return message ?? String(error);
}
