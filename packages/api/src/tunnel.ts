import config from "config";
import winston from "winston";
import { setTunnelUrl } from "./helpers/urls.js";

/**
 * Tijdens ontwikkelen op localhost kan Mollie de webhook niet bereiken. Met
 * USE_LOCALTUNNEL=true start de API een localtunnel en gaan de webhooks naar
 * het tunneladres. Optioneel een vaste subdomein: LOCALTUNNEL_SUBDOMAIN.
 */
export async function startTunnel(port: number): Promise<(() => void) | undefined> {
  if (!config.has("useLocaltunnel") || !config.get<boolean>("useLocaltunnel")) {
    return undefined;
  }
  if (process.env.NODE_ENV === "production") {
    winston.warn("useLocaltunnel staat aan in productie; tunnel niet gestart");
    return undefined;
  }

  const subdomain = config.has("localtunnel.subdomain") ? config.get<string>("localtunnel.subdomain") : undefined;
  const { default: localtunnel } = await import("localtunnel");
  try {
    const tunnel = await localtunnel({ port, subdomain });
    setTunnelUrl(tunnel.url);
    winston.info(`🌐 localtunnel actief: ${tunnel.url}`);
    winston.info(`   Mollie-webhook: ${tunnel.url}/api/payment/bank/:id`);
    tunnel.on("close", () => {
      winston.warn("localtunnel gesloten; webhooks gaan weer naar server.bank");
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
