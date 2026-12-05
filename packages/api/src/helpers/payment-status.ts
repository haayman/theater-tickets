/** betaalstatus van Mollie in gewone taal (zelfde teksten als packages/client/app/utils/paymentStatus.ts) */
const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: "Betaald",
  open: "Open",
  pending: "In behandeling",
  authorized: "Goedgekeurd",
  expired: "Verlopen",
  canceled: "Geannuleerd",
  failed: "Mislukt",
};

export function paymentStatusLabel(status: string) {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}
