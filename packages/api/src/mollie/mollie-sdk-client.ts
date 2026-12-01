import { Client } from "mollie-api-typescript";
import type { CreatePayment, CreateRefund, IMollieClient, MolliePayment } from "./mollie-client.js";

type PaymentResponse = Awaited<ReturnType<Client["payments"]["get"]>>;

const euro = (bedrag: number) => ({ currency: "EUR", value: bedrag.toFixed(2) });
const bedrag = (amount?: { value: string } | null) => (amount ? +amount.value : undefined);

function toPayment(p: PaymentResponse): MolliePayment {
  return {
    id: p.id,
    status: p.status,
    amount: +p.amount.value,
    amountRefunded: bedrag(p.amountRefunded),
    amountRemaining: bedrag(p.amountRemaining),
    paidAt: p.paidAt ? new Date(p.paidAt) : undefined,
    checkoutUrl: p.links.checkout?.href,
  };
}

/** IMollieClient met de officiële SDK (mollie-api-typescript) */
export class MollieSdkClient implements IMollieClient {
  private readonly client: Client;

  constructor(apiKey: string) {
    this.client = new Client({ security: { apiKey } });
  }

  async createPayment({ amount, description, redirectUrl, webhookUrl, metadata }: CreatePayment) {
    const payment = await this.client.payments.create({
      paymentRequest: { amount: euro(amount), description, redirectUrl, webhookUrl, metadata },
    });
    return toPayment(payment);
  }

  async getPayment(id: string) {
    return toPayment(await this.client.payments.get({ paymentId: id }));
  }

  async createRefund({ paymentId, amount, idempotencyKey }: CreateRefund) {
    const refund = await this.client.refunds.create({
      paymentId,
      idempotencyKey,
      refundRequest: { amount: euro(amount) },
    });
    return { amount: bedrag(refund.amount) ?? amount };
  }
}
