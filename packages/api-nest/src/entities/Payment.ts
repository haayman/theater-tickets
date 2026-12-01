import { Collection, DecimalType, type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToMany, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import type { Payment as MolliePayment } from "@mollie/api-client";
import winston from "winston";
import { getMollieClient } from "../mollie/mollie-client.js";
import { Ticket } from "./Ticket.js";
import { Reservering } from "./Reservering.js";

@Entity({ tableName: "payments" })
export class Payment {
  constructor(payment: MolliePayment, description: string) {
    this.payment = payment;
    this.payment_id = payment.id;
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
    return this.payment?.getCheckoutUrl() ?? undefined;
  }

  @Property({ persist: false })
  get amount(): number {
    return +this.payment?.amount?.value;
  }

  @Property({ persist: false })
  get amountRefunded(): number | undefined {
    return this.payment?.amountRefunded ? +this.payment.amountRefunded.value : undefined;
  }

  get amountRemaining(): number | undefined {
    return this.payment?.amountRemaining ? +this.payment.amountRemaining.value : undefined;
  }

  @Property({ persist: false })
  get paidAt(): Date | undefined {
    return this.payment?.paidAt ? new Date(this.payment.paidAt) : undefined;
  }

  @Property({ persist: false })
  get status(): string | undefined {
    const betaalstatus = this.payment?.status;
    if (betaalstatus && betaalstatus !== this.betaalstatus) {
      this.betaalstatus = betaalstatus;
    }
    return this.betaalstatus;
  }

  @Property({ persist: false })
  get refundable(): boolean | undefined {
    return this.payment?.isRefundable();
  }

  @Property({ persist: false })
  get isPaid(): boolean {
    return this.betaalstatus === "paid" || (this.payment?.isPaid ? this.payment.isPaid() : undefined);
  }

  finishLoading() {
    return this.initPayment();
  }

  async initPayment() {
    if (!this.payment && this.payment_id) {
      this.payment = await getMollieClient().payments.get(this.payment_id);
    }
  }

  /**
   * @param idempotencyKey zelfde sleutel = zelfde refund bij Mollie (bij een retry
   *   wordt dan niet opnieuw terugbetaald)
   */
  async refund(amount: number, idempotencyKey?: string) {
    try {
      return await getMollieClient().payments_refunds.create({
        paymentId: this.payment_id,
        amount: { currency: "EUR", value: amount.toFixed(2) },
        idempotencyKey,
      });
    } catch (e) {
      winston.error(e);
      throw e;
    }
  }
}
