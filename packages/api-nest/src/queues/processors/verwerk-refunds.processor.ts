import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { RefundHandler } from "../../payment/refund-handler.js";

/** betaal alle tickets met een positief saldo terug */
@Processor("verwerkRefunds")
export class VerwerkRefundsProcessor extends WorkerHost {
  constructor(private readonly em: EntityManager) {
    super();
  }

  async process() {
    await this.em.fork().transactional(async (em) => {
      const reserveringen = await em.find(
        Reservering,
        { tickets: { saldo: { $gt: 0 } } },
        // de tickets zijn al verkocht, daarom default filter uitschakelen
        { populate: Reservering.populate(), filters: false },
      );
      if (!reserveringen.length) return;

      winston.info(`verwerkRefunds ${reserveringen.length}`);
      for (const reservering of reserveringen) {
        await reservering.finishLoading();
        await new RefundHandler(em, reservering).refund();
      }
    });
  }
}
