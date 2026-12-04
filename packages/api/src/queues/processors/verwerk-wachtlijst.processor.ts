import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { QueryOrder } from "@mikro-orm/core";
import winston from "winston";
import { Reservering } from "../../entities/Reservering.js";
import { Uitvoering } from "../../entities/Uitvoering.js";
import { inTransaction } from "../../common/transaction.js";

/** haal wachtenden van de wachtlijst zolang er plaats is (op volgorde van aanmelding) */
@Processor("verwerkWachtlijst")
export class VerwerkWachtlijstProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process(job: { data: number }) {
    const uitvoeringId = job.data;
    winston.info(`verwerkWachtlijst ${uitvoeringId}`);

    await inTransaction(this.em, async (em, afterCommit) => {
      const uitvoering = await em.findOneOrFail(Uitvoering, { id: uitvoeringId });
      let vrije_plaatsen = uitvoering.vrije_plaatsen;

      const wachtenden = await em.find(
        Reservering,
        { uitvoering, wachtlijst: true },
        { populate: Reservering.populate(), orderBy: { created_at: QueryOrder.ASC } },
      );
      for (const wachtende of wachtenden) {
        if (wachtende.aantal <= vrije_plaatsen) {
          vrije_plaatsen -= wachtende.aantal;
          wachtende.wachtlijst = false;
          afterCommit(() => this.mail.sendReservering(wachtende, "uit_wachtlijst", `Er is plek: je kaarten voor ${wachtende.uitvoering.description()}`));
        }
      }
    });
  }
}
