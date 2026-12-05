import { Module } from "@nestjs/common";
import { ReserveringController } from "./reservering.controller.js";
import { PaymentController } from "../payment/payment.controller.js";
import { PROCESSORS } from "../queues/processors/index.js";
import { BetalingVerwerker } from "../payment/betaling-verwerker.js";

@Module({
  controllers: [ReserveringController, PaymentController],
  providers: [BetalingVerwerker, ...Object.values(PROCESSORS)],
})
export class ReserveringModule {}
