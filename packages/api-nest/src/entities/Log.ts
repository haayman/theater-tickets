import { basename } from "node:path";
import { type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import winston from "winston";
import { Reservering } from "./Reservering.js";

@Entity({ tableName: "logs" })
export class Log {
  constructor(message: string, sourceCode: string) {
    this.message = message;
    this.source_code = sourceCode;
  }

  @PrimaryKey()
  id!: number;

  @Property()
  created_at: Date = new Date();

  @Property({ type: "text" })
  message: string;

  @Property({ type: "text" })
  source_code: string;

  @ManyToOne(() => Reservering, { nullable: true })
  reservering?: Rel<Reservering>;

  toString() {
    return this.message;
  }

  /** voeg een logregel toe, met de aanroepende functie als bron */
  static addMessage(reservering: Reservering, message: string) {
    try {
      const caller = new Error().stack?.split("\n")[2] ?? "";
      const match = caller.match(/([^/\\(]+):(\d+):\d+\)?$/);
      const source = match ? `${basename(match[1])}(${match[2]})` : "";
      reservering.logs.add(new Log(message, source));
      winston.info(`${reservering} ${message}`);
    } catch (e) {
      // geen error als het loggen mislukt
      winston.info(message);
      winston.error(e);
    }
  }
}
