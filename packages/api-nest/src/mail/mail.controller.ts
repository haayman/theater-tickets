/**
 * iedereen van een of meer uitvoeringen een (vrije) mail sturen
 */
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import ejs from "ejs";
import { Mailer } from "./mailer.js";
import { findTemplate } from "./reservering-mail.js";
import { MailService } from "./mail.service.js";
import { Reservering } from "../entities/Reservering.js";
import { User } from "../entities/User.js";
import { Auth, CurrentUser } from "../auth/roles.guard.js";

function nl2br(str: string) {
  return (str + "").replace(/([^>\r\n]?)(\r\n|\n\r|\r|\n)/g, "$1<br />$2");
}

function renderContent(reservering: Reservering, template: string) {
  return nl2br(
    ejs.render(template, {
      reservering,
      naam: reservering.naam,
      email: reservering.email,
      findTemplate,
    }),
  );
}

@Controller("api/mail")
export class MailController {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {}

  /** met test=true alleen naar de ingelogde gebruiker, en de mail als antwoord */
  @Post()
  @HttpCode(200)
  @Auth("admin")
  async send(
    @CurrentUser() me: User,
    @Body() body: { subject: string; content: string; test?: boolean; uitvoeringIds?: number[] },
  ) {
    const { subject, content, test, uitvoeringIds } = body;
    let reserveringen: Reservering[];

    if (test) {
      const user = await this.em.findOneOrFail(User, { id: me.id });
      const reservering = new Reservering();
      reservering.naam = user.name;
      reservering.email = user.email;
      reserveringen = [reservering];
    } else {
      reserveringen = await this.em.find(Reservering, { uitvoering: { $in: uitvoeringIds } });
    }

    for (const reservering of reserveringen) {
      await this.mail.send("custom", { email: reservering.email, naam: reservering.naam }, subject, {
        content: renderContent(reservering, content),
        findTemplate,
      });
    }

    if (test) {
      return new Mailer()
        .setTemplate("custom")
        .render({ content: renderContent(reserveringen[0], content), findTemplate });
    }
    return `${reserveringen.length} mails verzonden`;
  }
}
