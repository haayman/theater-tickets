import { type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Reservering } from "./Reservering.js";

@Entity({ tableName: "statusupdates" })
export class StatusUpdate {
  constructor(status: string) {
    this.status = status;
  }

  @PrimaryKey()
  id!: number;

  @Property()
  created_at: Date = new Date();

  @Property()
  status: string;

  @ManyToOne(() => Reservering)
  reservering!: Rel<Reservering>;

  toString() {
    return this.status;
  }
}
