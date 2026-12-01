import jwt from "jsonwebtoken";
import config from "config";
import { getRoot } from "../helpers/urls.js";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { differenceInMinutes } from "date-fns";
import { type EventArgs } from "@mikro-orm/core";
import {
  BeforeCreate,
  BeforeUpdate,
  Entity,
  Enum,
  Index,
  PrimaryKey,
  Property,
} from "@mikro-orm/decorators/legacy";

export type IRole = "admin" | "speler" | "kassa";

export type IUser = {
  id?: string;
  username: string;
  name: string;
  password?: string;
  email: string;
  role: IRole;
};

@Entity({ tableName: "users" })
export class User {
  @PrimaryKey()
  id: string = crypto.randomUUID();

  @Property()
  @Index()
  username!: string;

  @Property({ hidden: true })
  password!: string;

  @Property()
  name!: string;

  @Property()
  email!: string;

  @Enum({ items: ["admin", "speler", "kassa"] })
  role!: IRole;

  async checkPassword(password: string): Promise<boolean> {
    return bcrypt.compare(password, this.password);
  }

  @BeforeUpdate()
  @BeforeCreate()
  async testPassword(args: EventArgs<this>) {
    if (args.changeSet?.payload?.password) {
      await this.hashPassword();
    }
  }

  async hashPassword() {
    const salt = await bcrypt.genSalt(5);
    this.password = await bcrypt.hash(this.password, salt);
  }

  getAuthToken(): string {
    return jwt.sign(
      { id: this.id, role: this.role, timestamp: new Date() },
      config.get<string>("jwtPrivateKey"),
    );
  }

  /** is de timestamp ouder dan 60 minuten */
  tokenExpired(timestamp: number | string): boolean {
    return differenceInMinutes(new Date(), new Date(timestamp)) >= 60;
  }

  getEditLink() {
    return `${getRoot()}/forgotten/${this.id}/${this.getHash()}`;
  }

  getHash() {
    return crypto
      .createHash("sha1")
      .update("" + this.id)
      .update(this.email)
      .digest("hex");
  }

  isAdministrator() {
    return this.role === "admin";
  }

  isSpeler() {
    return this.role === "speler" || this.isAdministrator();
  }

  isKassa() {
    return this.role === "kassa";
  }

  static fromJson(json: IUser): User {
    const user = new User();
    Object.assign(user, json);
    return user;
  }

  static hasRole(role: string, requiredRole: string) {
    const roles = {
      speler: ["speler"],
      admin: ["admin", "speler"],
      kassa: ["kassa"],
    };
    return roles[role]?.includes(requiredRole);
  }
}
