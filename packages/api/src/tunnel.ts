import config from "config";
import winston from "winston";
import { setTunnelUrl } from "./helpers/urls.js";

/**
 * Tijdens ontwikkelen op localhost kan Mollie de webhook niet bereiken. Met
 * USE_LOCALTUNNEL=true start de API een localtunnel naar de frontend
 * (LOCALTUNNEL_PORT, standaard 3000 van `nuxt dev`); die stuurt /api door naar
 * de API. Het tunneladres vervangt server.url én server.bank, zodat zowel de
 * redirect na het betalen als de webhook via de tunnel lopen.
 * Optioneel een vast subdomein: LOCALTUNNEL_SUBDOMAIN.
 */
export async function startTunnel(): Promise<(() => void) | undefined> {
  if (!config.has("useLocaltunnel") || !config.get<boolean>("useLocaltunnel")) {
    return undefined;
  }
  if (process.env.NODE_ENV === "production") {
    winston.warn("useLocaltunnel staat aan in productie; tunnel niet gestart");
    return undefined;
  }

  const subdomain = config.has("localtunnel.subdomain") ? config.get<string>("localtunnel.subdomain") : undefined;
  const port = config.get<number>("localtunnel.port");
  const { default: localtunnel } = await import("localtunnel");
  try {
    const tunnel = await localtunnel({ port, subdomain });
    setTunnelUrl(tunnel.url);
    winston.info(`🌐 localtunnel actief: ${tunnel.url} → frontend op poort ${port}`);
    winston.info(`   redirect na betalen: ${tunnel.url}/reserveren/:id/done`);
    winston.info(`   Mollie-webhook:      ${tunnel.url}/api/payment/bank/:id`);
    tunnel.on("close", () => {
      winston.warn("localtunnel gesloten; terug naar server.url en server.bank");
      setTunnelUrl(undefined);
    });
    tunnel.on("error", (e: Error) => winston.error(`localtunnel: ${e.message}`));
    return () => tunnel.close();
  } catch (e) {
    // zonder tunnel werkt alles, behalve de webhook
    winston.error(`localtunnel kon niet starten: ${(e as Error).message}`);
    return undefined;
  }
}
