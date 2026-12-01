import { Collection, DecimalType, type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToMany, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import type { MolliePayment } from "../mollie/mollie-client.js";
import winston from "winston";
import { getMollieClient } from "../mollie/mollie-client.js";
import { Ticket } from "./Ticket.js";
import { Reservering } from "./Reservering.js";

@Entity({ tableName: "payments" })
export class Payment {
  constructor(payment: MolliePayment, description: string) {
    this.payment = payment;
    this.payment_id = payment.id;
    this.betaalstatus = payment.status;
    this.description = description;
  }

  /** de betaling bij Mollie; wordt geladen via finishLoading() */
  @Property({ persist: false, hidden: true })
  private payment?: MolliePayment;

  @PrimaryKey()
  id!: number;

  @Property({ nullable: true })
  payment_id?: string;

  @Property({ nullable: true })
  betaalstatus?: string;

  @Property({ nullable: true })
  description?: string;

  @Property({ type: new DecimalType("number"), nullable: true })
  paidBack?: number;

  @ManyToOne(() => Reservering, { hidden: true })
  reservering!: Rel<Reservering>;

  @OneToMany(() => Ticket, (ticket) => ticket.payment)
  tickets = new Collection<Ticket>(this);

  // --------- virtuele attributen -----------
  @Property({ persist: false })
  get paymentUrl(): string | undefined {
    return this.payment?.checkoutUrl;
  }

  @Property({ persist: false })
  get amount(): number {
    return this.payment?.amount;
  }

  @Property({ persist: false })
  get amountRefunded(): number | undefined {
    return this.payment?.amountRefunded;
  }

  get amountRemaining(): number | undefined {
    return this.payment?.amountRemaining;
  }

  @Property({ persist: false })
  get paidAt(): Date | undefined {
    return this.payment?.paidAt;
  }

  /**
   * Actuele status bij Mollie (als die geladen is), anders de verwerkte status.
   * Wijzigt niets: `betaalstatus` wordt alleen bijgewerkt door BetalingVerwerker.
   */
  @Property({ persist: false })
  get status(): string | undefined {
    return this.payment?.status ?? this.betaalstatus;
  }

  /** de status bij Mollie wijkt af van wat we hebben verwerkt */
  get statusGewijzigd(): boolean {
    return !!this.payment && this.payment.status !== this.betaalstatus;
  }

  @Property({ persist: false })
  get refundable(): boolean | undefined {
    // terug te betalen: betaald en er staat nog een bedrag open
    return this.payment ? this.payment.status === "paid" && (this.payment.amountRemaining ?? 0) > 0 : undefined;
  }

  /** betaald volgens de verwerkte status (zie BetalingVerwerker) */
  @Property({ persist: false })
  get isPaid(): boolean {
    return this.betaalstatus === "paid";
  }

  finishLoading() {
    return this.initPayment();
  }

  async initPayment() {
    if (!this.payment && this.payment_id) {
      this.payment = await getMollieClient().getPayment(this.payment_id);
    }
  }

  /**
   * @param idempotencyKey zelfde sleutel = zelfde refund bij Mollie (bij een retry
   *   wordt dan niet opnieuw terugbetaald)
   */
  async refund(amount: number, idempotencyKey?: string) {
    try {
      return await getMollieClient().createRefund({ paymentId: this.payment_id, amount, idempotencyKey });
    } catch (e) {
      winston.error(e);
      throw e;
    }
  }
}
