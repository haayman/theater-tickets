import config from "config";

let tunnelUrl: string | undefined;

/**
 * Tijdens ontwikkelen (zie tunnel.ts): de tunnel wijst naar de frontend, die
 * /api doorstuurt naar de API. Het tunneladres vervangt dan zowel server.url
 * (redirect na betalen, links in mails) als server.bank (webhook).
 */
export function setTunnelUrl(url: string | undefined) {
  tunnelUrl = url;
}

/** basis-URL van de frontend (redirects, links in mails) */
export function getRoot(): string {
  return tunnelUrl ?? config.get("server.url");
}

export const getBetalingUrl = (id: string) => `${getRoot()}/reserveren/${id}/betalen`;
export const getResendUrl = (id: string) => `${getRoot()}/reserveren/${id}/resend`;
export const getEditLink = (id: string) => `${getRoot()}/reserveren/${id}`;
export const getTicketUrl = (id: string) => `${getRoot()}/reserveren/${id}/details`;
export const getQrUrl = (id: string) => `${getRoot()}/api/reservering/${id}/qr`;
export const getMailUrl = (id: string, template: string) =>
  `${getRoot()}/api/reservering/${id}/mail?template=${template}`;
export const redirectUrl = (id: string) => `${getRoot()}/reserveren/${id}/done`;

/** basis-URL waar Mollie de webhooks naartoe stuurt */
export function getWebhookRoot(): string {
  return tunnelUrl ?? config.get("server.bank");
}
export const webhookUrl = (id: string) => `${getWebhookRoot()}/api/payment/bank/${id}`;
