/** betaalstatus van Mollie in gewone taal, bv. in een chip */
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

/** Vuetify-kleur bij de status: groen betaald, rood mislukt, anders oranje (loopt nog) */
export function paymentStatusColor(status: string) {
  if (status === "paid") return "success";
  if (["expired", "canceled", "failed"].includes(status)) return "error";
  return "warning";
}
