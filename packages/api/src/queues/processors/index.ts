import type { Type } from "@nestjs/common";
import type { QueueName } from "../queue-names.js";
import { PaymentReceivedProcessor } from "./payment-received.processor.js";
import { ReserveringCreatedProcessor } from "./reservering-created.processor.js";
import { ReserveringUpdatedProcessor } from "./reservering-updated.processor.js";
import { ReserveringDeletedProcessor } from "./reservering-deleted.processor.js";
import { VerwerkWachtlijstProcessor } from "./verwerk-wachtlijst.processor.js";
import { VerwerkTekoopProcessor } from "./verwerk-tekoop.processor.js";
import { VerwerkRefundsProcessor } from "./verwerk-refunds.processor.js";
import { MailProcessor } from "./mail.processor.js";

/** per queue de processor (ook gebruikt door de nep-queues in de tests) */
export const PROCESSORS: Record<QueueName, Type<{ process(job: { name?: string; data: any }): Promise<unknown> }>> = {
  paymentReceived: PaymentReceivedProcessor,
  reserveringCreated: ReserveringCreatedProcessor,
  reserveringUpdated: ReserveringUpdatedProcessor,
  reserveringDeleted: ReserveringDeletedProcessor,
  verwerkWachtlijst: VerwerkWachtlijstProcessor,
  verwerkTekoop: VerwerkTekoopProcessor,
  verwerkRefunds: VerwerkRefundsProcessor,
  mail: MailProcessor,
};
