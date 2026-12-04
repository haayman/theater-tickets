import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { inTransaction } from "../../common/transaction.js";

/** nieuwe reservering: kaarten of wachtlijst-mail */
@Processor("reserveringCreated")
export class ReserveringCreatedProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {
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
        afterCommit(() => this.mail.sendReservering(reservering, "ticket", reservering.ticketsSubject()));
      } else if (reservering.wachtlijst) {
        afterCommit(() => this.mail.sendReservering(reservering, "wachtlijst", `Je staat op de wachtlijst voor ${reservering.uitvoering.description()}`));
      }
    });
  }
}
