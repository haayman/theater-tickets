import { queuePaymentStatus } from "./MockMollieClient.js";

/** de eerstvolgende betaling bij (de nep-)Mollie krijgt deze status */
export function mockPayment(status: string) {
  queuePaymentStatus(status);
}
