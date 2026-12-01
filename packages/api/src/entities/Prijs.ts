import { DecimalType, type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Voorstelling } from "./Voorstelling.js";

export type PrijsDTO = {
  description: string;
  prijs: number;
  role?: string;
};

@Entity({ tableName: "prijzen" })
export class Prijs {
  constructor({ prijs, description, role }: PrijsDTO) {
    this.description = description;
    this.prijs = prijs;
    this.role = role;
  }

  @PrimaryKey()
  id!: number;

  @Property()
  description!: string;

  // decimal in de database, als number in de code
  @Property({ type: new DecimalType("number") })
  prijs: number = 0;

  @Property({ nullable: true })
  role?: string;

  @ManyToOne(() => Voorstelling, { hidden: true })
  voorstelling!: Rel<Voorstelling>;

  toString() {
    return this.description;
  }
}
