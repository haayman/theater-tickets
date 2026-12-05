import winston from "winston";
import type { Reservering } from "../entities/Reservering.js";
import { Payment } from "../entities/Payment.js";
import { Ticket } from "../entities/Ticket.js";
import { getMollieClient } from "../mollie/mollie-client.js";
import { redirectUrl, webhookUrl } from "../helpers/urls.js";

/** maak een Mollie-betaling aan voor de onbetaalde tickets (als dat nodig is) */
export async function paymentNeeded(reservering: Reservering): Promise<void> {
  await reservering.finishLoading();
  if (!reservering.newPaymentNeeded) {
    return;
  }
  const tickets = reservering.onbetaaldeTickets;
  const description = Ticket.description(tickets);
  const totaalBedrag = -Ticket.totaalSaldo(tickets);

  const webhook = webhookUrl(reservering.id);
  if (!webhook) {
    winston.warn("geen Mollie-webhook: server.bank is lokaal en er is geen tunnel; de betaling wordt verwerkt bij terugkeer op 'done'");
  }
  const payment = await getMollieClient().createPayment({
    amount: totaalBedrag,
    description,
    redirectUrl: redirectUrl(reservering.id),
    webhookUrl: webhook,
    metadata: { reservering_id: reservering.id },
  });
  winston.info(`new payment ${payment.id} for ${reservering.id}`);

  reservering.setStatus(payment.status);

  const newPayment = new Payment(payment, description);
  reservering.payments.add(newPayment);
  for (const ticket of tickets) {
    ticket.payment = newPayment;
  }
}
