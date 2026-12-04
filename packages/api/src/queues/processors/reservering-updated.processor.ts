import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { LockMode } from "@mikro-orm/core";
import { UnrecoverableError } from "bullmq";
import winston from "winston";
import { Log } from "../../entities/Log.js";
import { Reservering } from "../../entities/Reservering.js";
import { RefundHandler } from "../../payment/refund-handler.js";
import { inTransaction } from "../../common/transaction.js";

/** gewijzigde reservering: terugbetalen, nieuwe kaarten mailen of opruimen */
@Processor("reserveringUpdated")
export class ReserveringUpdatedProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process(job: { data: string }) {
    const reserveringId = job.data;
    winston.info(`reserveringUpdated, ${reserveringId}`);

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
      const verwijderen = !reservering.aantal && !reservering.wachtlijst;
      // een verwijderde reservering kan geen logregel meer krijgen
      afterCommit(() => this.mail.sendTeruggestort(reservering, refunded, { log: !verwijderen }));

      if (reservering.aantal && reservering.saldo >= 0) {
        afterCommit(() => this.mail.sendReservering(reservering, "ticket", reservering.ticketsSubject()));
      } else if (reservering.wachtlijst) {
        afterCommit(() => this.mail.sendReservering(reservering, "wachtlijst", `Je staat op de wachtlijst voor ${reservering.uitvoering.description()}`));
      } else if (verwijderen) {
        Log.addMessage(reservering, `reservering ${reservering.naam} verwijderd`);
        em.remove(reservering);
      }
    });
  }
}
