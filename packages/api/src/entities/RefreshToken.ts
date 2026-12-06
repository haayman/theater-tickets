import { type Rel } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { User } from "./User.js";

/** een sessie: de hash van het refresh-token uit de cookie (zie SessionService) */
@Entity({ tableName: "refresh_tokens" })
export class RefreshToken {
  @PrimaryKey()
  token_hash!: string;

  @ManyToOne(() => User, { deleteRule: "cascade" })
  user!: Rel<User>;

  @Property()
  created_at: Date = new Date();

  @Property()
  expires_at!: Date;
}
