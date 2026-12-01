import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import config from "config";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import winston from "winston";
import { Mailer } from "./mailer.js";
import { Log } from "../entities/Log.js";
import type { Reservering } from "../entities/Reservering.js";

/** zoek een (partial) template in de email_roots; app-specifieke roots gaan voor */
export function findTemplate(path: string) {
  const roots = config.get<string[]>("email_roots");
  if (!extname(path)) {
    path += ".ejs";
  }
  for (const root of roots) {
    const file = resolve(root, path);
    if (existsSync(file)) {
      winston.debug(`found file: ${file}`);
      return file;
    }
  }
}

export class ReserveringMail {
  /**
   * Verstuur een mail over een reservering. Fouten worden gelogd, niet gegooid.
   * Met `params.log === false` komt er geen logregel bij de reservering
   * (bv. als die net verwijderd is).
   */
  static async send(reservering: Reservering, templateName: string, subject: string, params: any = {}) {
    try {
      const mail = new Mailer();
      mail.setTemplate("index").setTo(reservering.email, reservering.naam).setSubject(subject);
      if (params.to) {
        mail.setTo(params.to);
      }

      await mail.send({ ...params, template: templateName, reservering, format, findTemplate, nl });
      winston.info(`Mail '${subject}' verzonden`, { to: reservering.email });
      winston.info(reservering.getMailUrl(templateName));
      if (params.log !== false) {
        Log.addMessage(reservering, `Mail '${subject}' verzonden`);
      }
    } catch (e) {
      // zorg dat de mailer nooit een error geeft die het proces stopt
      winston.error(e);
    }
  }

  static render(reservering: Reservering, templateName: string, params = {}) {
    return new Mailer()
      .setTemplate("index")
      .render({ ...params, template: templateName, reservering, format, nl, findTemplate });
  }
}
