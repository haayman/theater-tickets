/**
 * Nep-Mollie voor de tests: alles in het geheugen, geen HTTP.
 * Vervangt de provider MOLLIE_CLIENT (zie testApp.ts).
 *
 * - mockPayment(status) bepaalt de status van de eerstvolgende betaling: bij
 *   het aanmaken "open", bij elke get() daarna `status`
 * - een betaling aanmaken zonder mockPayment() is een fout in de test
 * - refunds worden vastgelegd in `refundRequests`
 */
import type { IMollieClient } from "../../src/mollie/mollie-client.js";
import { makeid } from "../reservering/makeid.js";

type Amount = { currency: string; value: string };

/** alle refund-verzoeken, voor controles in tests */
export const refundRequests: { paymentId: string; amount: Amount; idempotencyKey?: string }[] = [];

/** statussen voor de eerstvolgende betalingen (zie mockPayment) */
const komendeStatussen: string[] = [];
const betalingen = new Map<string, { params: { amount: Amount }; status: string }>();

export function queuePaymentStatus(status: string) {
  komendeStatussen.push(status);
}

/** tussen tests: geen klaargezette statussen, betalingen of refunds meer */
export function resetMollie() {
  komendeStatussen.length = 0;
  betalingen.clear();
  refundRequests.length = 0;
}

/** lijkt op een Payment van @mollie/api-client */
class FakePayment {
  resource = "payment";
  mode = "test";
  constructor(
    public id: string,
    public status: string,
    public amount: Amount,
  ) {}

  get amountRemaining() {
    return this.amount;
  }

  get paidAt() {
    return this.status === "paid" ? new Date().toISOString() : null;
  }

  getCheckoutUrl() {
    return this.status === "paid" ? null : `https://www.mollie.com/checkout/test-mode?id=${this.id}`;
  }

  isRefundable() {
    return true;
  }

  isPaid() {
    return this.status === "paid";
  }
}

const client = {
  payments: {
    async create(params: { amount: Amount }) {
      const status = komendeStatussen.shift();
      if (!status) {
        throw new Error("Mollie-mock: geen mockPayment() klaargezet voor deze betaling");
      }
      const id = `tr_${makeid()}`;
      betalingen.set(id, { params, status });
      return new FakePayment(id, "open", params.amount);
    },
    async get(id: string) {
      const betaling = betalingen.get(id);
      if (!betaling) {
        throw new Error(`Mollie-mock: onbekende betaling ${id}`);
      }
      return new FakePayment(id, betaling.status, betaling.params.amount);
    },
  },
  payments_refunds: {
    async create({ paymentId, ...params }: { paymentId: string; amount: Amount; idempotencyKey?: string }) {
      refundRequests.push({ paymentId, ...params });
      return { resource: "refund", id: `re_${makeid()}`, paymentId, amount: params.amount, status: "refunded" };
    },
  },
};

export class MollieClient {
  get mollie(): IMollieClient {
    return client as unknown as IMollieClient;
  }
}
