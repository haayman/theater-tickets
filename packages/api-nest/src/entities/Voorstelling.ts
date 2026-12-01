import { Collection, wrap } from "@mikro-orm/core";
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

  /** mikro-orm assign werkt niet goed met nieuwe/verwijderde prijzen/uitvoeringen */
  updateNestedEntities(collection: Collection<any>, newData: any[]) {
    const oldIds = collection.getItems().map((item) => item.id);
    const newIds = newData.map((item) => item.id);
    const updatedItems = collection
      .getItems()
      .filter((item) => oldIds.includes(item.id) && newIds.includes(item.id));
    for (const item of updatedItems) {
      wrap(item).assign(newData.find((p) => p.id === item.id));
    }
  }
}
