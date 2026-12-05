import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { LockMode } from "@mikro-orm/core";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { RefundHandler } from "../../payment/refund-handler.js";
import { inTransaction } from "../../common/transaction.js";

/** verwijderde reservering: terugbetalen en opruimen, of te koop aangeboden */
@Processor("reserveringDeleted")
export class ReserveringDeletedProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process(job: { data: string }) {
    const reserveringId = job.data;
    winston.info(`reserveringDeleted ${reserveringId}`);

    await inTransaction(this.em, async (em, afterCommit) => {
      const reservering = await em.findOne(
        Reservering,
        { id: reserveringId },
        // lock: niet tegelijk met een andere verwerking van deze reservering
        { populate: Reservering.populate(), lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!reservering) {
        throw new UnrecoverableError(`reservering ${reserveringId} niet gevonden`);
      }
      await reservering.finishLoading();
      const refunded = await new RefundHandler(em, reservering).refund();
      const verwijderen = !reservering.aantal;
      afterCommit(() => this.mail.sendTeruggestort(reservering, refunded, { log: !verwijderen }));

      if (verwijderen) {
        em.remove(reservering);
      } else {
        afterCommit(() =>
          this.mail.sendReservering(reservering, "tekoop", `Je kaarten voor ${reservering.uitvoering.description()} staan te koop`),
        );
      }
    });
  }
}
