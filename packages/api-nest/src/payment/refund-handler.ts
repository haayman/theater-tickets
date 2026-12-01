import type { EntityManager } from "@mikro-orm/core";
import winston from "winston";
import type { Payment } from "../entities/Payment.js";
import type { Reservering } from "../entities/Reservering.js";
import { Ticket } from "../entities/Ticket.js";
import { ReserveringMail } from "../mail/reservering-mail.js";

/** betaal tickets met een positief saldo terug via de betalingen van de reservering */
export class RefundHandler {
  private tickets: Ticket[];
  private payments: Record<string, { payment: Payment; amount: number }>;
  private teBetalenBedrag: number;

  constructor(
    private em: EntityManager,
    private reservering: Reservering,
  ) {
    this.tickets = this.terugtebetalenTickets();
    // saldo van alle openstaande bedragen (positief en negatief)
    this.teBetalenBedrag = Ticket.totaalSaldo(this.tickets);
    this.payments = this.terugtebetalenPayments();
  }

  terugtebetalenTickets(): Ticket[] {
    return this.reservering.tickets.getItems().filter((t) => t.saldo > 0);
  }

  /** alle betalingen waar nog een bedrag op staat dat terugbetaald kan worden */
  terugtebetalenPayments() {
    const payments: Record<string, { payment: Payment; amount: number }> = {};
    let teBetalenBedrag = this.teBetalenBedrag;
    for (const payment of this.reservering.payments) {
      if (teBetalenBedrag <= 0) break;
      if (payment.amountRemaining) {
        const amount = Math.min(teBetalenBedrag, payment.amountRemaining);
        payments[payment.id] = { payment, amount };
        teBetalenBedrag -= amount;
      }
    }
    return payments;
  }

  async refund() {
    if (!this.tickets.length) return;

    let refundedAmount = 0;
    for (const { payment, amount } of Object.values(this.payments)) {
      try {
        refundedAmount += +(await payment.refund(amount)).amount.value;
      } catch {
        // al gerefund. We hadden hier niet mogen komen
        winston.error(`Payment ${payment.payment_id} al teruggestort`);
      }
    }

    const refunded = refundedAmount;
    for (const ticket of this.tickets) {
      const amount = Math.min(ticket.saldo, refundedAmount);
      ticket.saldo -= amount;
      if (ticket.saldo === 0) {
        ticket.geannuleerd = true;
      }
      refundedAmount -= amount;
    }

    await ReserveringMail.send(this.reservering, "teruggestort", `€${refunded.toFixed(2)} teruggestort`, {
      bedrag: refunded,
    });
  }
}
