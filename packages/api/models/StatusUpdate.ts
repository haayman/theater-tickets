import {
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryKey,
  Property,
  wrap,
} from "@mikro-orm/core";
import { Reservering } from "./Reservering";

@Entity({ tableName: "statusupdates" })
export class StatusUpdate {
  constructor(status: string) {
    this.status = status;
  }

  @PrimaryKey()
  public id!: number;

  @Property()
  created_at: Date = new Date();

  @Property()
  status: string;

  @ManyToOne(() => Reservering)
  reservering!: Reservering;

  toString() {
    return this.status;
  }
}
