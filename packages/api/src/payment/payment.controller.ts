import { Body, Controller, Get, HttpCode, Param, Post, Res } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import type { Response } from "express";
import winston from "winston";
import { Reservering } from "../entities/Reservering.js";
import { fail } from "../common/exceptions.filter.js";
import type { JobQueue } from "../queues/queue-names.js";
import type { PaymentReceivedJob } from "../queues/processors/payment-received.processor.js";
import { BetalingVerwerker } from "./betaling-verwerker.js";
import { MollieWebhookDto } from "../dto/payment.dto.js";
import { SkipThrottle } from "@nestjs/throttler";

@Controller("api/payment")
export class PaymentController {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("paymentReceived") private readonly paymentReceived: JobQueue,
    private readonly betalingen: BetalingVerwerker,
  ) {}

  /**
   * Webhook van Mollie: alleen op de queue zetten en meteen antwoorden. De
   * verwerking (met retries) gebeurt in PaymentReceivedProcessor.
   */
  @Post("bank/:id")
  @HttpCode(200)
  // Mollie stuurt webhooks voor alle klanten vanaf dezelfde adressen; de webhook
  // zet alleen een job op de queue, die de status zelf bij Mollie ophaalt
  @SkipThrottle()
  async bank(@Param("id") id: string, @Body() body: MollieWebhookDto) {
    winston.info(`Mollie-webhook voor ${id}`, body);
    const job: PaymentReceivedJob = { reservering_id: id, payment_id: body.id };
    await this.paymentReceived.add("paymentReceived", job);
    return "OK";
  }

  /** Mollie stuurt de bezoeker na het betalen hierheen */
  @Get("done/:id")
  async done(@Param("id") id: string, @Res() res: Response) {
    // niet wachten op de webhook: de bezoeker wil nu weten of het gelukt is
    await this.betalingen.synchroniseer(id);
    const reservering = await this.em.findOneOrFail(
      Reservering,
      { id },
      { populate: Reservering.populate() },
    );
    await reservering.finishLoading();
    const isPaid = reservering.openstaandBedrag <= 0;
    res.redirect(`/reserveren/${id}/${isPaid ? "done" : "mislukt"}`);
  }
}
