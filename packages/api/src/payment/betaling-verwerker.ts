import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { LockMode } from "@mikro-orm/core";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Log } from "../entities/Log.js";
import { Reservering } from "../entities/Reservering.js";
import { Ticket } from "../entities/Ticket.js";
import { MailService } from "../mail/mail.service.js";
import { getMollieClient } from "../mollie/mollie-client.js";
import { inTransaction } from "../common/transaction.js";
import type { JobQueue } from "../queues/queue-names.js";

/**
 * Verwerkt een gewijzigde betaalstatus van Mollie: tickets betaald zetten,
 * doorverkoop starten en mailen.
 *
 * Idempotent: alleen als de status bij Mollie afwijkt van de opgeslagen
 * `betaalstatus`. Mollie roept de webhook vaker aan (retries, en ook bij een
 * refund of chargeback); dat mag niet tot dubbele verkoop of mails leiden.
 */
/** de status van een Mollie-betaling als begin van een logregel, bv. "Betaald" */
const PAYMENT_STATUS_TEXT: Record<string, string> = {
  paid: "Betaald",
  open: "Betaling open",
  pending: "Betaling in behandeling",
  authorized: "Betaling goedgekeurd",
  expired: "Betaling verlopen",
  canceled: "Betaling geannuleerd",
  failed: "Betaling mislukt",
};

export function paymentStatusText(status: string) {
  return PAYMENT_STATUS_TEXT[status] ?? `Betaling ${status}`;
}

@Injectable()
export class BetalingVerwerker {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("verwerkTekoop") private readonly verwerkTekoop: JobQueue,
    private readonly mail: MailService,
  ) {}

  /** @returns true als er een statuswijziging is verwerkt */
  async verwerk(reservering_id: string, payment_id: string): Promise<boolean> {
    return inTransaction(this.em, async (em, afterCommit) => {
      const reservering = await em.findOne(
        Reservering,
        { id: reservering_id },
        // lock: niet tegelijk met een andere verwerking van deze reservering
        { populate: Reservering.populate(), lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!reservering) {
        throw new UnrecoverableError(`Reservering ${reservering_id} niet gevonden`);
      }
      const payment = reservering.payments.getItems().find((p) => p.payment_id == payment_id);
      if (!payment) {
        throw new UnrecoverableError(`Payment ${payment_id} niet gevonden`);
      }
      await reservering.finishLoading();
      const molliePayment = await getMollieClient().getPayment(payment_id);
      const status = molliePayment.status;

      if (status === payment.betaalstatus) {
        winston.info(`betaling ${payment_id}: status ${status} is al verwerkt`);
        return false;
      }

      winston.info(`betaling ${payment_id}: ${payment.betaalstatus} → ${status}`);
      payment.betaalstatus = status;
      reservering.setStatus(status);
      await em.populate(payment, ["tickets"]);
      const tickets = payment.tickets.getItems();
      if (status === "paid") {
        for (const ticket of tickets) {
          ticket.saldo = 0;
        }
      }
      Log.addMessage(reservering, `${paymentStatusText(status)}: ${Ticket.description(tickets, ", ")}`);

      if (status === "paid") {
        afterCommit(() => this.verwerkTekoop.add("verwerkTekoop", molliePayment.amount));
        afterCommit(() =>
          this.mail.sendReservering(reservering, "confirmationPayment", reservering.ticketsSubject()),
        );
      } else if (["failed", "canceled", "expired"].includes(status)) {
        afterCommit(() => this.mail.sendReservering(reservering, "paymentFailure", `Betaling mislukt voor ${reservering.uitvoering.description()}`));
      }
      return true;
    });
  }

  /**
   * Vraag de betalingen van een reservering op bij Mollie en verwerk gewijzigde
   * statussen. Voor als de webhook niet (of nog niet) is aangekomen, bv. op
   * localhost of bij vertraging. Een storing bij Mollie wordt alleen gelogd.
   */
  async synchroniseer(reservering_id: string): Promise<void> {
    try {
      const reservering = await this.em.fork().findOne(
        Reservering,
        { id: reservering_id },
        { populate: ["payments"] },
      );
      for (const payment of reservering?.payments ?? []) {
        if (!payment.payment_id) continue;
        await payment.finishLoading();
        if (payment.statusGewijzigd) {
          await this.verwerk(reservering_id, payment.payment_id);
        }
      }
    } catch (e) {
      winston.error(`betalingen van ${reservering_id} synchroniseren: ${(e as Error).message}`);
    }
  }
}
