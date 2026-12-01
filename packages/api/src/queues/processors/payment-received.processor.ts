import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { LockMode } from "@mikro-orm/core";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Log } from "../../entities/Log.js";
import { Reservering } from "../../entities/Reservering.js";
import { Ticket } from "../../entities/Ticket.js";
import { getMollieClient } from "../../mollie/mollie-client.js";
import { inTransaction } from "../../common/transaction.js";
import type { JobQueue } from "../queue-names.js";

export type PaymentReceivedJob = { reservering_id: string; payment_id: string };

/**
 * Mollie meldt (via de webhook) dat de status van een betaling is gewijzigd.
 * Bij een fout probeert BullMQ het opnieuw; een onbekende reservering of
 * betaling heeft geen zin om te herhalen.
 */
@Processor("paymentReceived")
export class PaymentReceivedProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("verwerkTekoop") private readonly verwerkTekoop: JobQueue,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process(job: { data: PaymentReceivedJob }) {
    const { reservering_id, payment_id } = job.data;
    winston.info(`paymentReceived(${reservering_id}, ${payment_id})`);

    await inTransaction(this.em, async (em, afterCommit) => {
      const reservering = await em.findOne(
        Reservering,
        { id: reservering_id },
        // lock: niet tegelijk met een andere verwerking van deze reservering
        { populate: Reservering.populate(), lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!reservering) {
        throw new UnrecoverableError(`Reservering ${reservering_id} niet gevonden`);
      }
      await reservering.finishLoading();

      const molliePayment = await getMollieClient().payments.get(payment_id);
      const payment = reservering.payments.getItems().find((p) => p.payment_id == molliePayment.id);
      if (!payment) {
        throw new UnrecoverableError(`Payment ${molliePayment.id} niet gevonden`);
      }
      await em.populate(payment, ["tickets"]);

      reservering.setStatus(payment.status);

      const tickets = payment.tickets.getItems();
      if (payment.status === "paid") {
        for (const ticket of tickets) {
          ticket.saldo = 0;
        }
      }
      Log.addMessage(reservering, `Status ${Ticket.description(tickets)}: ${payment.status}`);

      if (payment.status == "paid") {
        afterCommit(() => this.verwerkTekoop.add("verwerkTekoop", +molliePayment.amount.value));
        afterCommit(() =>
          this.mail.sendReservering(reservering, "confirmationPayment", `Kaarten voor ${reservering}`),
        );
      } else {
        afterCommit(() => this.mail.sendReservering(reservering, "paymentFailure", "Betaling mislukt"));
      }
    });
  }
}
