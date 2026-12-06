import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { type FilterQuery, LockMode, wrap } from "@mikro-orm/core";
import type { Response } from "express";
import qr from "qr-image";
import winston from "winston";
import { Reservering } from "../entities/Reservering.js";
import type { User } from "../entities/User.js";
import { Auth, CurrentUser } from "../auth/roles.guard.js";
import { fail } from "../common/exceptions.filter.js";
import { parseReserveringQuery, type QueryParams } from "../common/parse-query.js";
import { reserveringIcs } from "../helpers/ics.js";
import { ReserveringMail, isReserveringTemplate } from "../mail/reservering-mail.js";
import { MailService } from "../mail/mail.service.js";
import { BetalingVerwerker } from "../payment/betaling-verwerker.js";
import { paymentNeeded } from "../payment/payment-needed.js";
import type { JobQueue } from "../queues/queue-names.js";
import { TicketHandler } from "./ticket-handler.js";
import { CreateReserveringDto, UpdateReserveringDto } from "../dto/reservering.dto.js";
import { MailLimit, PaymentLimit, ReserveringLimit } from "../rate-limit/rate-limit.js";

@Controller("api/reservering")
export class ReserveringController {
  constructor(
    private readonly em: EntityManager,
    private readonly mailService: MailService,
    private readonly betalingen: BetalingVerwerker,
    @InjectQueue("reserveringCreated") private readonly reserveringCreated: JobQueue,
    @InjectQueue("reserveringUpdated") private readonly reserveringUpdated: JobQueue,
    @InjectQueue("reserveringDeleted") private readonly reserveringDeleted: JobQueue,
    @InjectQueue("verwerkWachtlijst") private readonly verwerkWachtlijst: JobQueue,
  ) {}

  @Get()
  @Auth()
  findAll(@Query() query: QueryParams & { uitvoering_id?: string }) {
    const options = parseReserveringQuery<Reservering>([...Reservering.populate()], query);
    const where: FilterQuery<Reservering> = {};
    if (query.uitvoering_id) {
      where.uitvoering = { id: +query.uitvoering_id };
    }
    return this.em.find(Reservering, where, options);
  }

  @Get(":id")
  async findOne(@Param("id") id: string, @Query() query: QueryParams) {
    await this.betalingen.synchroniseer(id);
    const options = parseReserveringQuery<Reservering>([...Reservering.populate()], query);
    const reservering = await this.em.findOne(Reservering, { id }, options);
    if (!reservering) {
      fail(404, "niet gevonden");
    }
    await reservering.finishLoading();
    // geen nieuwe betaling bij alleen bekijken: dat doet newPayment ("betalen")
    return reservering;
  }

  @Post()
  @HttpCode(200)
  @ReserveringLimit()
  async create(@Body() body: CreateReserveringDto, @CurrentUser() user?: User) {
    const em = this.em.fork();
    await em.begin();
    try {
      // de tickets worden door de TicketHandler verwerkt
      const { tickets, ...data } = body;
      const reservering = em.create(Reservering, data as any);
      em.persist(reservering);

      await em.populate(reservering, Reservering.populate());
      new TicketHandler(em, reservering).update(tickets, user?.role);

      this.checkAantalPlaatsen(reservering);

      reservering.wachtlijst = await reservering.moetInWachtrij(em, false);
      await paymentNeeded(reservering);
      await reservering.finishLoading();

      await em.commit();
      await this.reserveringCreated.add("reserveringCreated", reservering.id);
      return reservering;
    } catch (e) {
      winston.error(e);
      await em.rollback();
      throw e;
    }
  }

  @Put(":id")
  async update(@Param("id") id: string, @Body() body: UpdateReserveringDto, @CurrentUser() user?: User) {
    const em = this.em.fork();
    await em.begin();
    try {
      const { tickets, ...data } = body;
      // lock: niet tegelijk met een job die deze reservering verwerkt
      const reservering = await em.findOneOrFail(Reservering, { id }, { lockMode: LockMode.PESSIMISTIC_WRITE });
      if (reservering.ingenomen) {
        fail(405, "reservering is al ingenomen");
      }

      wrap(reservering).assign(data as any);
      await em.populate(reservering, Reservering.populate());
      await reservering.finishLoading();
      new TicketHandler(em, reservering).update(tickets, user?.role);

      this.checkAantalPlaatsen(reservering);

      reservering.wachtlijst = await reservering.moetInWachtrij(em, true);
      await paymentNeeded(reservering);

      await em.commit();
      await this.reserveringUpdated.add("reserveringUpdated", reservering.id);
      await this.verwerkWachtlijst.add("verwerkWachtlijst", reservering.uitvoering.id);
      return reservering;
    } catch (e) {
      winston.error(e);
      await em.rollback();
      throw e;
    }
  }

  @Delete(":id")
  async remove(@Param("id") id: string) {
    const em = this.em.fork();
    await em.begin();
    try {
      // lock: niet tegelijk met een job die deze reservering verwerkt
      const reservering = await em.findOneOrFail(Reservering, { id }, { lockMode: LockMode.PESSIMISTIC_WRITE });
      if (reservering.ingenomen) {
        fail(405, "reservering is al ingenomen");
      }
      await em.populate(reservering, Reservering.populate());
      new TicketHandler(em, reservering).update([]);

      await em.commit();
      await this.reserveringDeleted.add("reserveringDeleted", reservering.id);
      await this.verwerkWachtlijst.add("verwerkWachtlijst", reservering.uitvoering.id);
      return reservering;
    } catch (e) {
      winston.error(e);
      await em.rollback();
      throw e;
    }
  }

  /** kassa: bezoeker is binnen */
  @Put(":id/ingenomen")
  @Auth("kassa")
  async ingenomen(@Param("id") id: string) {
    const reservering = await this.em.findOneOrFail(Reservering, { id });
    if (reservering.ingenomen) {
      fail(405, "reservering is al ingenomen");
    }
    reservering.ingenomen = new Date();
    await this.em.flush();
    return reservering;
  }

  /** kaarten of betalingsherinnering opnieuw mailen */
  @Get(":id/resend")
  @MailLimit()
  async resend(@Param("id") id: string) {
    await this.betalingen.synchroniseer(id);
    const reservering = await this.em.findOne(Reservering, { id }, { populate: Reservering.populate() });
    if (!reservering) {
      fail(404, "niet gevonden");
    }
    await reservering.finishLoading();
    if (reservering.saldo >= 0) {
      await this.mailService.sendReservering(reservering, "ticket", reservering.ticketsSubject());
    } else {
      await this.mailService.sendReservering(reservering, "paymentFailure", `Betalingsherinnering voor ${reservering.uitvoering.description()}`);
    }
    return "OK";
  }

  @Post(":id/newPayment")
  @HttpCode(200)
  @PaymentLimit()
  async newPayment(@Param("id") id: string) {
    // misschien is er al betaald, maar is de webhook nog niet verwerkt
    await this.betalingen.synchroniseer(id);
    const em = this.em.fork();
    const reservering = await em.transactional(async (em) => {
      const reservering = await em.findOneOrFail(Reservering, { id }, { populate: Reservering.populate() });
      await reservering.finishLoading();
      await paymentNeeded(reservering);
      return reservering;
    });
    const paymentUrl = reservering.paymentUrl;
    return paymentUrl ? { paymentUrl } : {};
  }

  /**
   * De mail zoals de bezoeker hem krijgt (de link "online versie"). Iedereen met
   * het id kan dit opvragen: alleen bekende mails (de naam gaat naar het
   * bestandssysteem) en bij een fout geen details naar buiten.
   */
  @Get(":id/mail")
  async mail(@Param("id") id: string, @Query() query: Record<string, string>) {
    const template = query.template || "ticket";
    if (!isReserveringTemplate(template)) {
      fail(404, "Deze mail bestaat niet");
    }
    const reservering = await this.em.findOne(Reservering, { id }, { populate: Reservering.populate() });
    if (!reservering) {
      fail(404, "Deze reservering bestaat niet");
    }
    await reservering.finishLoading();
    try {
      // alleen de naam uit de url: andere parameters (bedrag, thema) mogen de mail niet veranderen
      return await ReserveringMail.render(reservering, template);
    } catch (error) {
      winston.error(`mail ${template} voor ${id}: ${(error as Error).stack ?? error}`);
      fail(500, "Deze mail kan nu niet getoond worden");
    }
  }

  /** "zet in je agenda": de voorstelling als iCalendar-bestand */
  @Get(":id/agenda.ics")
  async agenda(@Param("id") id: string, @Res() res: Response) {
    const reservering = await this.em.findOne(Reservering, { id }, { populate: ["uitvoering.voorstelling"] });
    if (!reservering) {
      fail(404, "niet gevonden");
    }
    res
      .type("text/calendar; charset=utf-8")
      .set("Content-Disposition", 'inline; filename="voorstelling.ics"')
      .send(reserveringIcs(reservering));
  }

  @Get(":id/qr")
  async qr(@Param("id") id: string, @Res() res: Response) {
    const reservering = await this.em.findOne(Reservering, { id });
    if (!reservering) {
      fail(404, "niet gevonden");
    }
    const png = qr.imageSync(reservering.getTicketUrl(), { type: "png", size: 5, margin: 3 });
    res.type("png").send(png);
  }

  /** meer tickets dan de zaal groot is komen nooit van de wachtlijst af */
  private checkAantalPlaatsen(reservering: Reservering) {
    if (reservering.aantal > reservering.uitvoering.aantal_plaatsen) {
      fail(400, `Er zijn maximaal ${reservering.uitvoering.aantal_plaatsen} plaatsen beschikbaar voor deze uitvoering`);
    }
  }
}
