import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { MailService } from "../../mail/mail.service.js";
import { LockMode } from "@mikro-orm/core";
import winston from "winston";
import { Log } from "../../entities/Log.js";
import { Reservering } from "../../entities/Reservering.js";
import { Ticket } from "../../entities/Ticket.js";
import type { JobQueue } from "../queue-names.js";
import { inTransaction } from "../../common/transaction.js";

/**
 * Er is `verkochtBedrag` binnengekomen: verkoop daarmee te-koop-tickets (oudste
 * eerst). Bewust over alle uitvoeringen heen: voor de refund maakt het niet uit
 * voor welke voorstelling het geld binnenkomt.
 */
@Processor("verwerkTekoop")
export class VerwerkTekoopProcessor extends WorkerHost {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("verwerkRefunds") private readonly verwerkRefunds: JobQueue,
    private readonly mail: MailService,
  ) {
    super();
  }

  async process(job: { data: number }) {
    let verkochtBedrag = job.data;
    if (!verkochtBedrag) return;
    winston.info(`verwerkTekoop(${verkochtBedrag})`);

    await inTransaction(this.em, async (em, afterCommit) => {
      const reserveringen = new Map<Reservering, Ticket[]>();
      const tekoop = await em.find(
        Ticket,
        { tekoop: true },
        {
          orderBy: { created_at: "asc" },
          populate: ["prijs", "reservering.logs", "reservering.uitvoering"],
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );

      for (const ticket of tekoop) {
        if (ticket.prijs.prijs <= verkochtBedrag) {
          verkochtBedrag -= ticket.prijs.prijs;
          await ticket.finishLoading();
          ticket.verkocht = true;
          ticket.tekoop = false;
          // saldo wordt positief en moet dus uitbetaald worden
          ticket.saldo = ticket.prijs.prijs;
          reserveringen.set(ticket.reservering, [...(reserveringen.get(ticket.reservering) ?? []), ticket]);
        } else {
          winston.info(`${ticket} niet verkocht vanwege te laag bedrag`);
        }
      }

      for (const [reservering, tickets] of reserveringen) {
        await em.populate(reservering, Reservering.populate());
        const description = Ticket.description(tickets);
        Log.addMessage(reservering, `${description} verkocht`);
        const subject = `Verkocht: ${Ticket.description(tickets, ", ")} voor ${reservering.uitvoering.description()}`;
        afterCommit(() => this.mail.sendReservering(reservering, "verkocht", subject));
      }
      // de verkochte tickets hebben nu een positief saldo: terugbetalen
      afterCommit(() => this.verwerkRefunds.add("verwerkRefunds", null));
    });
  }
}
