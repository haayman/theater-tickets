import crypto from "node:crypto";
import config from "config";
import { differenceInCalendarDays, subDays } from "date-fns";
import { Collection, EntityManager, type Rel, wrap } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToMany, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import winston from "winston";
import { Uitvoering } from "./Uitvoering.js";
import { Log } from "./Log.js";
import { Ticket } from "./Ticket.js";
import { Payment } from "./Payment.js";
import { StatusUpdate } from "./StatusUpdate.js";
import { TicketAggregator } from "../helpers/TicketAggregator.js";
import { googleCalendarUrl } from "../helpers/ics.js";
import {
  getAgendaUrl,
  getBetalingUrl,
  getEditLink,
  getMailUrl,
  getQrUrl,
  getTicketUrl,
  redirectUrl,
} from "../helpers/urls.js";

@Entity({ tableName: "reserveringen" })
export class Reservering {
  @PrimaryKey()
  id: string = crypto.randomUUID();

  @Property()
  naam!: string;

  @Property()
  email!: string;

  @Property({ nullable: true })
  opmerking?: string;

  @Property({ nullable: true })
  opmerking_gebruiker?: string;

  @Property()
  wachtlijst: boolean = false;

  @Property({ nullable: true })
  ingenomen?: Date;

  @Property({ nullable: true })
  status?: string;

  @ManyToOne(() => Uitvoering, { deleteRule: "cascade" })
  uitvoering!: Rel<Uitvoering>;

  @OneToMany(() => Ticket, (ticket) => ticket.reservering, { orphanRemoval: true })
  tickets = new Collection<Ticket>(this);

  @OneToMany(() => Log, (log) => log.reservering)
  logs = new Collection<Log>(this);

  @OneToMany(() => StatusUpdate, (statusupdate) => statusupdate.reservering)
  statusupdates = new Collection<StatusUpdate>(this);

  @OneToMany(() => Payment, (payment) => payment.reservering)
  payments = new Collection<Payment>(this);

  @Property()
  created_at: Date = new Date();

  @Property({ onUpdate: () => new Date() })
  updated_at: Date = new Date();

  toString() {
    return `${this.aantal}x ${this.uitvoering}`;
  }

  /** onderwerp van de mail met de kaarten, bv. "Je kaarten voor Lear Niet op zaterdag 4 december om 20:00" */
  ticketsSubject() {
    return `Je ${this.aantal === 1 ? "kaart" : "kaarten"} voor ${this.uitvoering.description()}`;
  }

  /** tickets gaan naar de frontend als aantallen per prijs */
  toJSON() {
    const o: Record<string, unknown> = wrap(this, true).toObject();
    if (this.tickets.isInitialized()) {
      o.tickets = new TicketAggregator(this).toJSON();
    }
    return o;
  }

  async finishLoading() {
    await Promise.all([
      ...this.payments.getItems().map((p) => p.finishLoading()),
      ...this.tickets.getItems().map((t) => t.finishLoading()),
    ]);
  }

  get ticketAggregates() {
    return Object.values(new TicketAggregator(this).aggregates);
  }

  get validTickets(): Ticket[] | undefined {
    if (!this.tickets.isInitialized()) return undefined;
    return this.tickets.getItems().filter((t) => t.isValid);
  }

  get onbetaaldeTickets(): Ticket[] | undefined {
    return this.validTickets?.filter((t) => t.isPaid !== true && t.bedrag);
  }

  get newPaymentNeeded(): boolean {
    return (
      !this.wachtlijst &&
      !!this.onbetaaldeTickets.length &&
      this.payments.getItems().filter((p) => p.status == "open").length == 0
    );
  }

  @Property({ persist: false })
  get saldo(): number | undefined {
    return this.validTickets ? Ticket.totaalSaldo(this.validTickets) : undefined;
  }

  @Property({ persist: false })
  get openstaandBedrag(): number {
    return -this.saldo;
  }

  @Property({ persist: false })
  get bedrag(): number | undefined {
    if (!this.tickets.isInitialized()) {
      return undefined;
    }
    return this.validTickets?.reduce((bedrag, t) => bedrag + +t.bedrag, 0);
  }

  /** aantal gereserveerde plaatsen */
  @Property({ persist: false })
  get aantal(): number | undefined {
    if (!this.tickets.isInitialized()) {
      return undefined;
    }
    return this.validTickets?.length;
  }

  async moetInWachtrij(em: EntityManager, existing: boolean): Promise<boolean> {
    const vrije_plaatsen = existing
      ? // tel het aantal vrije plaatsen als je deze reservering niet meetelt
        await this.uitvoering.countVrijePlaatsen(em, this.id)
      : this.uitvoering.vrije_plaatsen;
    return vrije_plaatsen < this.aantal;
  }

  setStatus(status: string) {
    this.status = status;
    this.statusupdates.add(new StatusUpdate(status));
  }

  /** valt de uitvoering buiten de teruggave_termijn (dan kan er nog geld terug) */
  @Property({ persist: false })
  get teruggeefbaar(): boolean | undefined {
    if (!this.uitvoering) {
      return undefined;
    }
    const days = config.get<number>("teruggave_termijn");
    return differenceInCalendarDays(this.uitvoering.aanvang, new Date()) > days;
  }

  /** de laatste dag waarop annuleren nog geld terug oplevert (zie teruggeefbaar) */
  get lastRefundDate(): Date | undefined {
    if (!this.uitvoering) {
      return undefined;
    }
    return subDays(this.uitvoering.aanvang, config.get<number>("teruggave_termijn") + 1);
  }

  @Property({ persist: false })
  get paymentUrl(): string | undefined {
    if (!this.payments.isInitialized()) {
      return undefined;
    }
    const paymentUrl = this.payments.getItems().find((p) => p.paymentUrl)?.paymentUrl;
    winston.debug(`paymentUrl: ${paymentUrl}`);
    return paymentUrl;
  }

  getMailUrl(template: string) {
    return getMailUrl(this.id, template);
  }
  getBetalingUrl() {
    return getBetalingUrl(this.id);
  }
  getEditLink() {
    return getEditLink(this.id);
  }
  getQrUrl() {
    return getQrUrl(this.id);
  }
  getAgendaUrl() {
    return getAgendaUrl(this.id);
  }
  getGoogleAgendaUrl() {
    return googleCalendarUrl(this);
  }
  /** de pagina die de betaling controleert en doorstuurt naar geslaagd of mislukt */
  getDoneUrl() {
    return redirectUrl(this.id);
  }
  getTicketUrl() {
    return getTicketUrl(this.id);
  }

  static populate() {
    return [
      "uitvoering.voorstelling.prijzen",
      "tickets.payment",
      "tickets.prijs",
      "payments",
      "logs",
      "statusupdates",
    ] as const;
  }
}
