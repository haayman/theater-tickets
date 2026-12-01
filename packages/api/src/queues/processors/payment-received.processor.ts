import { Processor, WorkerHost } from "@nestjs/bullmq";
import winston from "winston";
import { BetalingVerwerker } from "../../payment/betaling-verwerker.js";

export type PaymentReceivedJob = { reservering_id: string; payment_id: string };

/**
 * Mollie meldt (via de webhook) dat er iets met een betaling is gebeurd.
 * Bij een fout probeert BullMQ het opnieuw; een onbekende reservering of
 * betaling heeft geen zin om te herhalen (UnrecoverableError).
 */
@Processor("paymentReceived")
export class PaymentReceivedProcessor extends WorkerHost {
  constructor(private readonly betalingen: BetalingVerwerker) {
    super();
  }

  async process(job: { data: PaymentReceivedJob }) {
    const { reservering_id, payment_id } = job.data;
    winston.info(`paymentReceived(${reservering_id}, ${payment_id})`);
    await this.betalingen.verwerk(reservering_id, payment_id);
  }
}
