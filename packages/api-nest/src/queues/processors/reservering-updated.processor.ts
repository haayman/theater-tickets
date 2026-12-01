import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import winston from "winston";
import { Log } from "../../entities/Log.js";
import { Reservering } from "../../entities/Reservering.js";
import { ReserveringMail } from "../../mail/reservering-mail.js";
import { RefundHandler } from "../../payment/refund-handler.js";

/** gewijzigde reservering: terugbetalen, nieuwe kaarten mailen of opruimen */
@Processor("reserveringUpdated")
export class ReserveringUpdatedProcessor extends WorkerHost {
  constructor(private readonly em: EntityManager) {
    super();
  }

  async process(job: { data: string }) {
    const reserveringId = job.data;
    winston.info(`reserveringUpdated, ${reserveringId}`);

    await this.em.fork().transactional(async (em) => {
      const reservering = await em.findOne(
        Reservering,
        { id: reserveringId },
        { populate: Reservering.populate() },
      );
      if (!reservering) {
        throw new Error(`reservering ${reserveringId} niet gevonden`);
      }
      await reservering.finishLoading();

      await new RefundHandler(em, reservering).refund();

      if (reservering.aantal && reservering.saldo >= 0) {
        await ReserveringMail.send(reservering, "ticket", `kaarten voor ${reservering}`);
      } else if (reservering.wachtlijst) {
        await ReserveringMail.send(reservering, "wachtlijst", "Je staat op de wachtlijst");
      } else if (!reservering.aantal) {
        Log.addMessage(reservering, `reservering ${reservering.naam} verwijderd`);
        em.remove(reservering);
      }
    });
  }
}
