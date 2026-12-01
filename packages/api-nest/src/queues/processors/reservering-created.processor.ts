import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { ReserveringMail } from "../../mail/reservering-mail.js";
import { inTransaction } from "../../common/transaction.js";

/** nieuwe reservering: kaarten of wachtlijst-mail */
@Processor("reserveringCreated")
export class ReserveringCreatedProcessor extends WorkerHost {
  constructor(private readonly em: EntityManager) {
    super();
  }

  async process(job: { data: string }) {
    const reserveringId = job.data;
    winston.info(`reserveringCreated, ${reserveringId}`);

    await inTransaction(this.em, async (em, afterCommit) => {
      const reservering = await em.findOne(
        Reservering,
        { id: reserveringId },
        { populate: Reservering.populate() },
      );
      if (!reservering) {
        throw new UnrecoverableError(`reservering ${reserveringId} niet gevonden`);
      }
      await reservering.finishLoading();
      if (reservering.saldo >= 0) {
        afterCommit(() => ReserveringMail.send(reservering, "ticket", `kaarten voor ${reservering}`));
      } else if (reservering.wachtlijst) {
        afterCommit(() => ReserveringMail.send(reservering, "wachtlijst", "Je staat op de wachtlijst"));
      }
    });
  }
}
