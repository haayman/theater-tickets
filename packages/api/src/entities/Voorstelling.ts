import { Collection } from "@mikro-orm/core";
import { Entity, Filter, OneToMany, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Uitvoering } from "./Uitvoering.js";
import { Prijs } from "./Prijs.js";

@Filter({ name: "active", cond: { active: true }, default: true })
@Entity({ tableName: "voorstellingen" })
export class Voorstelling {
  @PrimaryKey()
  id!: number;

  @Property()
  title!: string;

  @Property({ type: "text" })
  description!: string;

  @Property()
  active: boolean = true;

  @Property({ nullable: true })
  url?: string;

  @Property({ nullable: true })
  locatie?: string;

  @Property({ nullable: true })
  opmerkingen?: string;

  @Property({ nullable: true })
  poster?: string;

  @Property({ nullable: true })
  thumbnail?: string;

  @OneToMany(() => Prijs, (prijs) => prijs.voorstelling, { orphanRemoval: true })
  prijzen = new Collection<Prijs>(this);

  @OneToMany(() => Uitvoering, (uitvoering) => uitvoering.voorstelling, { orphanRemoval: true })
  uitvoeringen = new Collection<Uitvoering>(this);
}
