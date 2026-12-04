/**
 * iedereen van een of meer uitvoeringen een (vrije) mail sturen
 */
import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import { Mailer } from "./mailer.js";
import { findTemplate } from "./reservering-mail.js";
import { MailService } from "./mail.service.js";
import { checkFields, fillFields, MAIL_FIELDS } from "./fields.js";
import { MailDto } from "../dto/mail.dto.js";
import { Reservering } from "../entities/Reservering.js";
import { User } from "../entities/User.js";
import { Uitvoering } from "../entities/Uitvoering.js";
import { Ticket } from "../entities/Ticket.js";
import { Auth, CurrentUser } from "../auth/roles.guard.js";

/** een lege regel uit de editor is een lege <p>; zonder inhoud heeft die geen hoogte in de mail */
const keepEmptyLines = (html: string) => html.replace(/<p>\s*<\/p>/g, "<p>&nbsp;</p>");

/** wat de velden nodig hebben (voorstelling, datum, kaarten en bedragen) */
const POPULATE = ["uitvoering.voorstelling", "tickets.prijs"] as const;

@Controller("api/mail")
export class MailController {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {}

  /** de velden die de editor kan invoegen */
  @Get("fields")
  @Auth("admin")
  fields() {
    return MAIL_FIELDS.map(({ key, label, group, kind }) => ({ key, label, group, kind }));
  }

  /**
   * met test=true alleen naar de ingelogde gebruiker (of met previewOnly naar
   * niemand), en de mail als antwoord;
   * de velden komen dan uit de nieuwste reservering van de uitvoeringen
   */
  @Post()
  @HttpCode(200)
  @Auth("admin")
  async send(
    @CurrentUser() me: User,
    @Body() body: MailDto,
  ) {
    const { subject, test, previewOnly, uitvoeringIds } = body;
    const content = keepEmptyLines(body.content);
    checkFields(content);

    if (test) {
      const user = await this.em.findOneOrFail(User, { id: me.id });
      const reservering = await this.em.findOne(
        Reservering,
        { uitvoering: { $in: uitvoeringIds } },
        { populate: POPULATE, orderBy: { created_at: "desc" } },
      );
      const html = fillFields(content, reservering ?? (await this.exampleReservering(user, uitvoeringIds!)));
      if (!previewOnly) {
        await this.mail.send("custom", { email: user.email, naam: user.name }, subject, { content: html, findTemplate });
      }
      return new Mailer().setTemplate("custom").render({ content: html, findTemplate });
    }

    const reserveringen = await this.em.find(
      Reservering,
      { uitvoering: { $in: uitvoeringIds } },
      { populate: POPULATE },
    );
    for (const reservering of reserveringen) {
      await this.mail.send("custom", { email: reservering.email, naam: reservering.naam }, subject, {
        content: fillFields(content, reservering),
        findTemplate,
      });
    }
    return `${reserveringen.length} mails verzonden`;
  }

  /**
   * voor een test als de uitvoeringen geen reserveringen hebben: jij, met 2
   * onbetaalde kaarten voor de eerste uitvoering en een verzonnen id (de links
   * werken dus niet). Alleen in het geheugen: geladen in een eigen fork, die
   * nooit geflusht wordt.
   */
  private async exampleReservering(user: User, uitvoeringIds: number[]) {
    const uitvoering = await this.em
      .fork()
      .findOneOrFail(Uitvoering, { id: uitvoeringIds[0] }, { populate: ["voorstelling.prijzen"] });
    const reservering = Object.assign(new Reservering(), { naam: user.name, email: user.email, uitvoering });
    const prijs = uitvoering.voorstelling.prijzen.getItems()[0];
    if (prijs) reservering.tickets.add(new Ticket(prijs, false, -prijs.prijs), new Ticket(prijs, false, -prijs.prijs));
    return reservering;
  }
}
