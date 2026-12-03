import { type IReservering, Reservering } from "./Reservering";

export interface ILog {
  id: number;
  message: string;
  created_at: string;
  reservering?: IReservering;
};

/** begin van de logregel per Mollie-status, zoals de API ze nu schrijft */
const PAYMENT_STATUS_TEXT: Record<string, string> = {
  paid: "Betaald",
  open: "Betaling open",
  pending: "Betaling in behandeling",
  authorized: "Betaling goedgekeurd",
  expired: "Betaling verlopen",
  canceled: "Betaling geannuleerd",
  failed: "Betaling mislukt",
};

/** oud formaat: "Status <kaarten>: <status van Mollie>" */
const OLD_PAYMENT_STATUS = /^Status ([\s\S]+): (paid|open|pending|authorized|expired|canceled|failed)$/;

export class Log {
  id: number;
  message: string;
  created_at: Date;
  reservering?: Reservering;

  constructor(params: ILog) {
    this.id = params.id;
    this.message = params.message;
    this.created_at = new Date(params.created_at);
    if (params.reservering) {
      this.reservering = new Reservering(params.reservering);
    }
  }

  /** het bericht om te tonen; oudere betaalregels in de vorm van nu ("Betaald: 2x toegang: €20.00") */
  get text(): string {
    const match = this.message.match(OLD_PAYMENT_STATUS);
    if (!match) return this.message;
    const [, tickets, status] = match;
    return `${PAYMENT_STATUS_TEXT[status!]}: ${tickets!.split("\n").join(", ")}`;
  }

  toString() {
    return `${this.created_at} ${this.message})`;
  }
}
