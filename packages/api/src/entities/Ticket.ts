import { DecimalType, type Rel } from "@mikro-orm/core";
import { Entity, Filter, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Payment } from "./Payment.js";
import { Prijs } from "./Prijs.js";
import { Reservering } from "./Reservering.js";
import { formatMoney } from "../helpers/money.js";

// negeer alle verkochte en geannuleerde tickets
@Filter({ name: "valid", cond: { verkocht: false, geannuleerd: false }, default: true })
@Entity({ tableName: "tickets" })
export class Ticket {
  constructor(prijs: Prijs, betaald = false, saldo = 0) {
    this.prijs = prijs;
    this.betaald = betaald;
    this.saldo = saldo;
  }

  @PrimaryKey()
  id!: number;

  @Property()
  created_at: Date = new Date();

  @Property({ onUpdate: () => new Date() })
  updated_at: Date = new Date();

  @Property({ nullable: true })
  deleted_at?: Date;

  @Property()
  betaald: boolean = false;

  @Property()
  tekoop: boolean = false;

  @Property()
  geannuleerd: boolean = false;

  @Property()
  verkocht: boolean = false;

  // positief: moet worden terugbetaald; negatief: moet nog worden betaald
  @Property({ type: new DecimalType("number") })
  saldo: number = 0;

  @ManyToOne(() => Reservering, { hidden: true })
  reservering!: Rel<Reservering>;

  @ManyToOne(() => Prijs)
  prijs!: Rel<Prijs>;

  @ManyToOne(() => Payment, { nullable: true })
  payment?: Rel<Payment>;

  get openstaandBedrag() {
    return -this.saldo;
  }

  get isValid() {
    return !this.verkocht && !this.geannuleerd && !this.terugBetalen;
  }

  /** het ticket wordt terugbetaald, maar dat is nog niet gebeurd */
  get terugBetalen() {
    return this.saldo > 0;
  }

  @Property({ persist: false })
  get bedrag(): number {
    if (!this.prijs) {
      throw new Error("geen prijs");
    }
    return +this.prijs.prijs;
  }

  @Property({ persist: false })
  get isPaid(): boolean {
    return this.betaald || (this.payment && this.payment.isPaid);
  }

  toString() {
    return `1x ${this.prijs}`;
  }

  /** beschrijving van een groep tickets, bv. "2x volwassenen: €20.00" */
  static description(tickets: Pick<Ticket, "prijs">[], separator = "\n"): string {
    const counter: Record<number, { count: number; prijs: Prijs }> = {};
    for (const t of tickets) {
      counter[t.prijs.id] ??= { prijs: t.prijs, count: 0 };
      counter[t.prijs.id].count++;
    }
    return Object.values(counter)
      .map((c) => `${c.count}x ${c.prijs}: ${formatMoney(c.count * c.prijs.prijs)}`)
      .join(separator);
  }

  /** totaal saldo over een set tickets (positief of negatief) */
  static totaalSaldo(tickets: Pick<Ticket, "saldo">[]): number {
    return tickets.reduce((totaal, t) => totaal + t.saldo, 0);
  }

  static totaalBedrag(tickets: Ticket[]): number {
    return tickets.reduce((totaal, t) => totaal + t.bedrag, 0);
  }

  async finishLoading() {
    await this.payment?.finishLoading();
  }
}
