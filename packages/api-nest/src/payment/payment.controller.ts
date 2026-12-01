import { Body, Controller, Get, HttpCode, Param, Post, Res } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import type { Response } from "express";
import winston from "winston";
import { Reservering } from "../entities/Reservering.js";
import { PaymentService } from "./payment.service.js";

@Controller("api/payment")
export class PaymentController {
  constructor(
    private readonly em: EntityManager,
    private readonly payments: PaymentService,
  ) {}

  /** webhook van Mollie */
  @Post("bank/:id")
  @HttpCode(200)
  async bank(@Param("id") id: string, @Body() body: { id: string }) {
    winston.info(body);
    await this.payments.paymentReceived(id, body.id);
    return "OK";
  }

  /** Mollie stuurt de bezoeker na het betalen hierheen */
  @Get("done/:id")
  async done(@Param("id") id: string, @Res() res: Response) {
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
