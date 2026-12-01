import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import winston from "winston";
import { Log } from "../entities/Log.js";
import { Reservering } from "../entities/Reservering.js";
import { Ticket } from "../entities/Ticket.js";
import { ReserveringMail } from "../mail/reservering-mail.js";
import { getMollieClient } from "../mollie/mollie-client.js";
import type { JobQueue } from "../queues/queue-names.js";

@Injectable()
export class PaymentService {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("verwerkTekoop") private readonly verwerkTekoop: JobQueue,
  ) {}

  /** webhook van Mollie: status van een betaling is gewijzigd */
  async paymentReceived(reservering_id: string, payment_id: string) {
    winston.info(`paymentReceived(${reservering_id}, ${payment_id})`);
    try {
      await this.em.fork().transactional(async (em) => {
        const reservering = await em.findOneOrFail(
          Reservering,
          { id: reservering_id },
          { populate: Reservering.populate() },
        );
        await reservering.finishLoading();

        const molliePayment = await getMollieClient().payments.get(payment_id);
        if (!molliePayment) {
          throw new Error(`unknown mollie_payment ${payment_id}`);
        }
        const payment = reservering.payments.getItems().find((p) => p.payment_id == molliePayment.id);
        if (!payment) {
          throw new Error(`Payment ${molliePayment.id} niet gevonden`);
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
          await this.verwerkTekoop.add("verwerkTekoop", +molliePayment.amount.value);
          await ReserveringMail.send(reservering, "confirmationPayment", `Kaarten voor ${reservering}`);
        } else {
          await ReserveringMail.send(reservering, "paymentFailure", "Betaling mislukt");
        }
      });
    } catch (e) {
      // Mollie niet laten herhalen bij een fout; zoals in de oude app alleen loggen
      winston.error(e);
    }
  }
}
