import jwt from "jsonwebtoken";
import config from "config";
import { getRoot } from "../helpers/urls.js";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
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

/** zo lang geldt een access-token; daarna ververst de site het met de sessie-cookie */
const ACCESS_TOKEN_LIFETIME = "15m";
export const ACCESS_TOKEN_SCOPE = "api";
/** sid: de sessie (zie SessionService) waarmee het token is gemaakt */
export type AccessTokenPayload = { id: string; role: IRole; scope?: string; sid?: string };

const RESET_LINK_VALIDITY_MS = 60 * 60 * 1000; // een uur
const WELCOME_LINK_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000; // een week

export type IRole = "admin" | "speler" | "kassa";

/** kosten van bcrypt (2^rondes); de tests gebruiken er minder */
const bcryptRounds = () => config.get<number>("bcryptRounds");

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
    this.password = await bcrypt.hash(this.password, bcryptRounds());
  }

  /** gehasht met minder rondes dan nu de bedoeling is */
  needsRehash(): boolean {
    return bcrypt.getRounds(this.password) < bcryptRounds();
  }

  getAuthToken(sessionId?: string): string {
    const payload: AccessTokenPayload = { id: this.id, role: this.role, scope: ACCESS_TOKEN_SCOPE, sid: sessionId };
    return jwt.sign(payload, config.get<string>("jwtPrivateKey"), { expiresIn: ACCESS_TOKEN_LIFETIME });
  }

  /** link uit "wachtwoord vergeten": een uur geldig */
  getEditLink() {
    return this.passwordLink(RESET_LINK_VALIDITY_MS);
  }

  /** link in de welkomstmail en van create-admin: een week geldig */
  getWelcomeLink() {
    return this.passwordLink(WELCOME_LINK_VALIDITY_MS);
  }

  private passwordLink(validityMs: number) {
    return `${getRoot()}/forgotten/${this.id}/${this.getResetToken(validityMs)}`;
  }

  /**
   * Token voor de link om zelf een wachtwoord in te stellen: verlooptijd en een
   * handtekening (HMAC met de geheime sleutel) over id, verlooptijd en de huidige
   * wachtwoord-hash. Niet uit te rekenen zonder de sleutel, en ongeldig zodra het
   * wachtwoord verandert: de link werkt dus maar één keer.
   */
  getResetToken(validityMs = RESET_LINK_VALIDITY_MS): string {
    const expires = Date.now() + validityMs;
    return `${expires}.${this.resetSignature(expires)}`;
  }

  checkResetToken(token: string | undefined): boolean {
    const [expires, signature] = (token ?? "").split(".");
    if (!/^\d+$/.test(expires) || !signature || +expires < Date.now()) {
      return false;
    }
    const expected = Buffer.from(this.resetSignature(+expires));
    const given = Buffer.from(signature);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  }

  private resetSignature(expires: number): string {
    return crypto
      .createHmac("sha256", config.get<string>("jwtPrivateKey"))
      .update(`wachtwoord:${this.id}:${expires}:${this.password}`)
      .digest("base64url");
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
