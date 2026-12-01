import config from "config";

export function getRoot(): string {
  return config.get("server.url");
}

export const getBetalingUrl = (id: string) => `${getRoot()}/reserveren/${id}/betalen`;
export const getResendUrl = (id: string) => `${getRoot()}/reserveren/${id}/resend`;
export const getEditLink = (id: string) => `${getRoot()}/reserveren/${id}`;
export const getTicketUrl = (id: string) => `${getRoot()}/reserveren/${id}/details`;
export const getQrUrl = (id: string) => `${getRoot()}/api/reservering/${id}/qr`;
export const getMailUrl = (id: string, template: string) =>
  `${getRoot()}/api/reservering/${id}/mail?template=${template}`;
export const redirectUrl = (id: string) => `${getRoot()}/reserveren/${id}/done`;

let tunnelUrl: string | undefined;

/** tijdens ontwikkelen: webhooks via de tunnel (zie tunnel.ts) */
export function setTunnelUrl(url: string | undefined) {
  tunnelUrl = url;
}

/** basis-URL waar Mollie de webhooks naartoe stuurt */
export function getWebhookRoot(): string {
  return tunnelUrl ?? config.get("server.bank");
}
export const webhookUrl = (id: string) => `${getWebhookRoot()}/api/payment/bank/${id}`;
