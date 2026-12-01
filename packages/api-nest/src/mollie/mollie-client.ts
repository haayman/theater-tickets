/**
 * Mollie-client. De entity Payment heeft hem nodig (finishLoading/refund) en
 * kan geen NestJS-DI gebruiken; MollieModule registreert daarom de actieve
 * client hier. Tests vervangen de provider MOLLIE_CLIENT door een mock.
 */
import type {
  Payment,
  PaymentCreateParams,
  PaymentRefundCreateParams,
  Refund,
} from "@mollie/api-client";

export const MOLLIE_CLIENT = Symbol("MOLLIE_CLIENT");

export interface IMollieClient {
  payments: {
    create(params: PaymentCreateParams): Promise<Payment>;
    get(id: string): Promise<Payment>;
  };
  payments_refunds: {
    create(params: PaymentRefundCreateParams): Promise<Refund>;
  };
}

let current: IMollieClient | undefined;

export function setMollieClient(client: IMollieClient) {
  current = client;
}

export function getMollieClient(): IMollieClient {
  if (!current) {
    throw new Error("Mollie-client niet geïnitialiseerd (MollieModule ontbreekt?)");
  }
  return current;
}
