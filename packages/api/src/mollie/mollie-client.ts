/**
 * Mollie, in de termen van deze app. De rest van de code (en de tests) praat
 * alleen met deze interface; MollieSdkClient vertaalt hem naar de officiële SDK.
 *
 * De entity Payment heeft de client nodig (finishLoading/refund) en kan geen
 * NestJS-DI gebruiken; MollieModule registreert daarom de actieve client hier.
 * Tests vervangen de provider MOLLIE_CLIENT door een nep-client.
 */
export const MOLLIE_CLIENT = Symbol("MOLLIE_CLIENT");

/** een betaling bij Mollie (bedragen in euro's) */
export interface MolliePayment {
  id: string;
  /** open, pending, authorized, paid, canceled, expired, failed */
  status: string;
  amount: number;
  amountRefunded?: number;
  amountRemaining?: number;
  paidAt?: Date;
  /** waar de bezoeker kan betalen (alleen zolang de betaling open is) */
  checkoutUrl?: string;
}

export interface CreatePayment {
  amount: number;
  description: string;
  redirectUrl: string;
  /** zonder: geen webhook (lokaal zonder tunnel) */
  webhookUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateRefund {
  paymentId: string;
  amount: number;
  /** zelfde sleutel = zelfde refund (een retry betaalt niet opnieuw terug) */
  idempotencyKey?: string;
}

export interface IMollieClient {
  createPayment(params: CreatePayment): Promise<MolliePayment>;
  getPayment(id: string): Promise<MolliePayment>;
  /** @returns het terugbetaalde bedrag */
  createRefund(params: CreateRefund): Promise<{ amount: number }>;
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
