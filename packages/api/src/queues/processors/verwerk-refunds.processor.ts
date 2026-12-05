import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { LockMode } from "@mikro-orm/core";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { RefundHandler } from "../../payment/refund-handler.js";
import { inTransaction } from "../../common/transaction.js";

/** betaal alle tickets met een positief saldo terug */
@Processor("verwerkRefunds")
export class VerwerkRefundsProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process() {
    // de tickets zijn al verkocht, daarom default filter uitschakelen
    const ids = (
      await this.em.fork().find(
        Reservering,
        { tickets: { saldo: { $gt: 0 } } },
        { fields: ["id"], filters: false },
      )
    ).map((r) => r.id);
    if (!ids.length) return;

    winston.info(`verwerkRefunds ${ids.length}`);
    // per reservering een eigen transactie: één mislukte refund draait de rest niet terug
    for (const id of ids) {
      await inTransaction(this.em, async (em, afterCommit) => {
        // opnieuw laden met lock: misschien is hij intussen al door een andere job verwerkt
        const reservering = await em.findOne(
          Reservering,
          { id },
          { populate: Reservering.populate(), filters: false, lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        if (!reservering) return;
        await reservering.finishLoading();
        const refunded = await new RefundHandler(em, reservering).refund();
        afterCommit(() => this.mail.sendTeruggestort(reservering, refunded));
      });
    }
  }
}
