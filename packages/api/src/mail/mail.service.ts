import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import winston from "winston";
import { Mailer, type MailMessage } from "./mailer.js";
import { reserveringMailParams, reserveringSubject } from "./reservering-mail.js";
import { formatMoney } from "../helpers/money.js";
import type { Reservering } from "../entities/Reservering.js";
import type { JobQueue } from "../queues/queue-names.js";

/** na het versturen een logregel bij de reservering */
export interface MailLog {
  reserveringId: string;
  tekst: string;
}

export interface MailJob {
  message: MailMessage;
  log?: MailLog;
}

/**
 * Mails worden hier meteen gerenderd (met de data van dat moment) en als
 * kant-en-klaar bericht op de mailqueue gezet. Het versturen gebeurt in de
 * MailProcessor, met retries als de mailserver even niet wil.
 */
@Injectable()
export class MailService {
  constructor(@InjectQueue("mail") private readonly queue: JobQueue) {}

  async send(
    template: string,
    to: { email: string; naam?: string },
    subject: string,
    params: object = {},
    log?: MailLog,
  ) {
    const message = await new Mailer()
      .setTemplate(template)
      .setTo(to.email, to.naam)
      .setSubject(subject)
      .compose(params);
    const job: MailJob = { message, log };
    await this.queue.add("mail", job);
  }

  /**
   * Mail over een reservering. Fouten worden gelogd, niet gegooid.
   * - `params.to`: naar een ander adres
   * - `params.log === false`: geen logregel (bv. als de reservering net verwijderd is)
   */
  async sendReservering(reservering: Reservering, templateName: string, defaultSubject: string, params: any = {}) {
    try {
      const subject = await reserveringSubject(reservering, templateName, defaultSubject);
      const to = params.to ? { email: params.to } : { email: reservering.email, naam: reservering.naam };
      const log = params.log === false ? undefined : { reserveringId: reservering.id, tekst: `Mail '${subject}' verzonden` };
      await this.send("index", to, subject, reserveringMailParams(reservering, templateName, params), log);
      winston.info(`Mail '${subject}' klaargezet`, { to: to.email });
    } catch (e) {
      winston.error(e);
    }
  }

  /** mail "€ x teruggestort voor …" (niets als er niets is terugbetaald) */
  async sendTeruggestort(reservering: Reservering, refunded: number | undefined, { log = true } = {}) {
    if (refunded === undefined) return;
    await this.sendReservering(reservering, "teruggestort", `${formatMoney(refunded)} teruggestort voor ${reservering.uitvoering.description()}`, {
      bedrag: refunded,
      log,
    });
  }
}
