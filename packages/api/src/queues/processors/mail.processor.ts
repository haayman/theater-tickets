import { Processor, WorkerHost } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { createTransport } from "nodemailer";
import config from "config";
import winston from "winston";
import { Log } from "../../entities/Log.js";
import { Reservering } from "../../entities/Reservering.js";
import { inTransaction } from "../../common/transaction.js";
import type { MailJob } from "../../mail/mail.service.js";

/** verstuurt een kant-en-klare mail; bij een fout probeert BullMQ het opnieuw */
@Processor("mail")
export class MailProcessor extends WorkerHost {
  constructor(private readonly em: EntityManager) {
    super();
  }

  async process(job: { data: MailJob }) {
    const { message, log } = job.data;
    await createTransport(config.get<object>("mail_transport")).sendMail(message);
    winston.info(`Mail '${message.subject}' verzonden`, { to: message.to });

    if (log) {
      // de mail is weg: een mislukte logregel mag niet tot opnieuw versturen leiden
      try {
        await inTransaction(this.em, async (em) => {
          const reservering = await em.findOne(Reservering, { id: log.reserveringId });
          reservering?.logs.add(new Log(log.tekst, "mail"));
        });
      } catch (e) {
        winston.error(e);
      }
    }
  }
}
