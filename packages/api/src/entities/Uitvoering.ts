import { format } from "date-fns";
import { nl } from "date-fns/locale";
import { Collection, EntityManager, type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToMany, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Voorstelling } from "./Voorstelling.js";
import { Reservering } from "./Reservering.js";
import type { Ticket } from "./Ticket.js";

export type UitvoeringDTO = {
  aantal_plaatsen: number;
  aanvang: Date;
  deur_open: Date;
  extra_text?: string;
};

@Entity({ tableName: "uitvoeringen" })
export class Uitvoering {
  constructor({ aantal_plaatsen, aanvang, deur_open, extra_text }: UitvoeringDTO) {
    this.aantal_plaatsen = aantal_plaatsen;
    this.aanvang = new Date(aanvang);
    this.deur_open = new Date(deur_open);
    this.extra_text = extra_text;
  }

  @PrimaryKey()
  id!: number;

  @Property()
  aantal_plaatsen!: number;

  @Property()
  aanvang: Date = new Date();

  @Property()
  deur_open: Date = new Date();

  @Property({ nullable: true })
  extra_text?: string;

  // ------------------- bijgewerkt door triggers ----------
  @Property()
  gereserveerd: number = 0;

  @Property()
  wachtlijst: number = 0;

  @Property()
  te_koop: number = 0;

  @Property()
  vrije_plaatsen: number = 0;
  // ------------------- /bijgewerkt door triggers ----------

  @ManyToOne(() => Voorstelling)
  voorstelling!: Rel<Voorstelling>;

  @OneToMany(() => Reservering, (reservering) => reservering.uitvoering)
  reserveringen = new Collection<Reservering>(this);

  @Property({ persist: false })
  get tickets(): Ticket[] | undefined {
    return this.reserveringen.isInitialized()
      ? this.reserveringen
          .getItems()
          .reduce((tickets: Ticket[], r) => tickets.concat(r.tickets.getItems()), [])
      : undefined;
  }

  async countGereserveerd(em: EntityManager, reservering_id: string): Promise<number> {
    const result = await em.getConnection().execute(
      `
      SELECT count(*) as count FROM tickets
      WHERE reservering_id in
      (select id from reserveringen where uitvoering_id = ? and not wachtlijst)
      and reservering_id <> ?
      and not tekoop
      and saldo <= 0
      and not geannuleerd
      AND not verkocht`,
      [this.id, reservering_id],
    );
    return +result[0].count;
  }

  async countVrijePlaatsen(em: EntityManager, reservering_id: string) {
    return Math.max(this.aantal_plaatsen - (await this.countGereserveerd(em, reservering_id)), 0);
  }

  @Property({ persist: false })
  get status(): string {
    const { wachtlijst, vrije_plaatsen, te_koop: tekoop } = this;
    const retval: string[] = [];

    if (vrije_plaatsen) {
      retval.push(`<span>${vrije_plaatsen} vrije plaats${vrije_plaatsen == 1 ? "" : "en"}</span>`);
    } else {
      retval.push(`<b>Uitverkocht</b>`);
    }
    if (!vrije_plaatsen || wachtlijst) {
      retval.push(` <span>wachtlijst: ${wachtlijst || 0}</span>`);
    }
    if (tekoop) {
      retval.push(` te koop: ${tekoop}`);
    }
    return retval.join(", ");
  }

  toString() {
    return `${this.extra_text || ""} ${format(this.aanvang, "EEEE d MMM HH:mm", { locale: nl })}`;
  }

  /** bv. "Lear Niet op zaterdag 4 december om 20:00" */
  description() {
    return `${this.voorstelling.title} op ${format(this.aanvang, "EEEE d MMMM 'om' HH:mm", { locale: nl })}`;
  }
}
