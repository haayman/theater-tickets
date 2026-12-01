import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { ReserveringMail } from "../../mail/reservering-mail.js";
import { RefundHandler } from "../../payment/refund-handler.js";

/** verwijderde reservering: terugbetalen en opruimen, of te koop aangeboden */
@Processor("reserveringDeleted")
export class ReserveringDeletedProcessor extends WorkerHost {
  constructor(private readonly em: EntityManager) {
    super();
  }

  async process(job: { data: string }) {
    const reserveringId = job.data;
    winston.info(`reserveringDeleted ${reserveringId}`);

    await this.em.fork().transactional(async (em) => {
      const reservering = await em.findOneOrFail(
        Reservering,
        { id: reserveringId },
        { populate: Reservering.populate() },
      );
      await reservering.finishLoading();
      await new RefundHandler(em, reservering).refund();

      if (!reservering.aantal) {
        em.remove(reservering);
      } else {
        await ReserveringMail.send(reservering, "gewijzigd", `${reservering} te koop aangeboden`);
      }
    });
  }
}
