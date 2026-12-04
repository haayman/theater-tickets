/**
 * Op de frontend wordt alleen over tickets gecommuniceerd als aantal per prijs,
 * bijvoorbeeld: 3x volwassene, 2x vrijkaartje. Intern worden losse tickets
 * gehanteerd. Deze class verzamelt de losse tickets in aggregates.
 */
import winston from "winston";
import type { Prijs } from "../entities/Prijs.js";
import type { Reservering } from "../entities/Reservering.js";
import { Ticket } from "../entities/Ticket.js";
import { formatMoney } from "./money.js";

export type TicketDTO = {
  prijs: Prijs;
  aantal: number;
};

export class TicketAggregator {
  public aggregates: Record<number, Aggregate> = {};

  constructor(public reservering: Reservering) {
    const prijzen = reservering.uitvoering?.voorstelling?.prijzen;
    if (prijzen?.isInitialized()) {
      for (const prijs of prijzen) {
        this.aggregates[prijs.id] = new Aggregate(prijs, reservering.tickets.getItems());
      }
    } else {
      winston.error("geen prijzen bekend");
    }
  }

  toJSON() {
    return Object.values(this.aggregates)
      .sort((a, b) => b.prijs.prijs - a.prijs.prijs) // aflopende prijs
      .map((a) => a.toJSON());
  }

  /** alle tickets die te koop staan */
  get tekoop() {
    return this.reservering.tickets.getItems().filter((t) => t.tekoop);
  }
}

export class Aggregate {
  constructor(
    public prijs: Prijs,
    public tickets: Ticket[] = [],
  ) {
    this.tickets = tickets.filter((t) => t.prijs.id == prijs.id);
  }

  toJSON() {
    return {
      prijs: this.prijs,
      aantal: this.aantal,
      aantalBetaald: this.aantalBetaald,
      aantalTekoop: this.aantalTekoop,
      aantalTerugbetalen: this.aantalTerugbetalen,
      bedrag: this.bedrag,
    };
  }

  get validTickets() {
    return this.tickets.filter((t) => !(t.geannuleerd || t.verkocht));
  }

  get aantalBetaald() {
    return this.validTickets.filter((t) => t.isPaid).length;
  }

  get tekoop() {
    return this.validTickets.filter((t) => t.tekoop);
  }

  get terugbetalen() {
    return this.validTickets.filter((t) => t.saldo > 0);
  }

  get aantalTerugbetalen() {
    return this.terugbetalen.length;
  }

  get aantalTekoop() {
    return this.tekoop.length;
  }

  get aantal() {
    return this.validTickets.length;
  }

  get bedrag() {
    return Ticket.totaalBedrag(this.validTickets);
  }

  toString() {
    const { aantal, aantalTekoop, aantalTerugbetalen } = this;
    let retval = `${aantal}x ${this.prijs}: ${formatMoney(aantal * this.prijs.prijs)}`;
    if (aantalTekoop) {
      retval += ` waarvan ${aantalTekoop} te koop`;
    }
    if (aantalTerugbetalen) {
      retval += ` ${aantalTekoop ? "en" : "waarvan"} ${aantalTerugbetalen} wacht op terugbetaling`;
    }
    return retval;
  }
}
