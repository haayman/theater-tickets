/**
 * Nep-Mollie voor de tests: alles in het geheugen, geen HTTP.
 * Vervangt de provider MOLLIE_CLIENT (zie testApp.ts).
 *
 * - mockPayment(status) bepaalt de status van de eerstvolgende betaling: bij
 *   het aanmaken "open", bij elke getPayment() daarna `status`
 * - een betaling aanmaken zonder mockPayment() is een fout in de test
 * - refunds worden vastgelegd in `refundRequests`
 */
import type {
  CreatePayment,
  CreateRefund,
  IMollieClient,
  MolliePayment,
} from "../../src/mollie/mollie-client.js";
import { makeid } from "../reservering/makeid.js";

/** alle refund-verzoeken, voor controles in tests */
export const refundRequests: CreateRefund[] = [];

/** statussen voor de eerstvolgende betalingen (zie mockPayment) */
const komendeStatussen: string[] = [];
const betalingen = new Map<string, { amount: number; status: string }>();

export function queuePaymentStatus(status: string) {
  komendeStatussen.push(status);
}

/** tussen tests: geen klaargezette statussen, betalingen of refunds meer */
export function resetMollie() {
  komendeStatussen.length = 0;
  betalingen.clear();
  refundRequests.length = 0;
}

function payment(id: string, status: string, amount: number): MolliePayment {
  const paid = status === "paid";
  return {
    id,
    status,
    amount,
    amountRemaining: amount,
    paidAt: paid ? new Date() : undefined,
    checkoutUrl: paid ? undefined : `https://www.mollie.com/checkout/test-mode?id=${id}`,
  };
}

class FakeMollieClient implements IMollieClient {
  async createPayment({ amount }: CreatePayment) {
    const status = komendeStatussen.shift();
    if (!status) {
      throw new Error("Mollie-mock: geen mockPayment() klaargezet voor deze betaling");
    }
    const id = `tr_${makeid()}`;
    betalingen.set(id, { amount, status });
    return payment(id, "open", amount);
  }

  async getPayment(id: string) {
    const betaling = betalingen.get(id);
    if (!betaling) {
      throw new Error(`Mollie-mock: onbekende betaling ${id}`);
    }
    return payment(id, betaling.status, betaling.amount);
  }

  async createRefund(params: CreateRefund) {
    refundRequests.push(params);
    return { amount: params.amount };
  }
}

export class MollieClient {
  readonly mollie: IMollieClient = new FakeMollieClient();
}
