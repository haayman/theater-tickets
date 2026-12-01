import { IMollieClient } from "../../src/mollie/mollie-client.js";
import axiosModule, { type AxiosStatic } from "axios";

// axios 0.21 heeft CJS-typen die niet goed samengaan met nodenext
const axios = axiosModule as unknown as AxiosStatic;
import winston from "winston";

export const endpoint = "https://api.mollie.com:443";

/** alle refund-verzoeken aan (de mock van) Mollie, voor controles in tests */
export const refundRequests: { paymentId: string; amount: { value: string }; idempotencyKey?: string }[] = [];

process.env.DEBUG = "nock.*";

class Payment {
  constructor(data) {
    Object.assign(this, data);
  }
  // @mollie/api-client 3.x naam
  getCheckoutUrl() {
    return this.getPaymentUrl();
  }

  getPaymentUrl() {
    // @ts-ignore
    return this._links?.checkout?.href;
  }

  isRefundable() {
    return true;
  }

  isPaid() {
    // @ts-ignore
    return this.status === "paid";
  }
}

function createMollieClient() {
  return {
    payments: {
      async create(params) {
        winston.info(`mock create`);
        const { data } = await axios.post(`${endpoint}/payments`, params);
        return new Payment(data);
      },
      async get(paymentId) {
        const { data } = await axios.get(
          `${endpoint}/v2/payments/${paymentId}`
        );
        return new Payment(data);
      },
    },
    payments_refunds: {
      async create({ paymentId, ...params }) {
        refundRequests.push({ paymentId, ...(params as any) });
        const { data } = await axios.post(
          `${endpoint}/v2/payments/${paymentId}/refunds`,
          params
        );
        return data;
      },
    },
  };
}

export class MollieClient {
  private client: IMollieClient;
  constructor() {
    // @ts-ignore
    this.client = createMollieClient();
  }
  get mollie() {
    return this.client;
  }
}
