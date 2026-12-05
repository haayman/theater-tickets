/**
 * Eerste beheerder voor een nieuwe organisatie (of een extra beheerder als niemand
 * meer kan inloggen). Drukt de link af waarmee de beheerder zelf een wachtwoord
 * instelt; er wordt niets gemaild, want bij een nieuwe organisatie werkt de mail
 * misschien nog niet.
 *
 *   node dist/cli/create-admin.js <gebruikersnaam> <e-mail> [naam]
 *
 * In de container (zie deploy/README.md):
 *   docker compose exec api node /app/node_modules/@theater-tickets/api/dist/cli/create-admin.js anna anna@voorbeeld.nl "Anna"
 */
import "reflect-metadata";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import winston from "winston";
import { MikroORM } from "@mikro-orm/mysql";
import type { EntityManager } from "@mikro-orm/mysql";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { User } from "../entities/User.js";
import { CreateUserDto } from "../dto/user.dto.js";
import { generatePassword } from "../helpers/password.js";
import { mikroOrmOptions } from "../database/database.module.js";

export class CreateAdminError extends Error {}

/** maakt de beheerder aan en geeft de link om het wachtwoord in te stellen */
export async function createAdmin(
  em: EntityManager,
  { username, email, name = username }: { username: string; email: string; name?: string },
): Promise<{ user: User; link: string }> {
  const data = plainToInstance(CreateUserDto, { username, email, name, role: "admin" });
  const errors = await validate(data);
  if (errors.length) {
    const messages = errors.flatMap((error) => Object.values(error.constraints ?? {}));
    throw new CreateAdminError(messages.join("; "));
  }
  if (await em.findOne(User, { username })) {
    throw new CreateAdminError(`gebruiker ${username} bestaat al`);
  }
  // een onbekend wachtwoord tot de beheerder er zelf een instelt via de link
  const user = em.create(User, { ...data, password: generatePassword() } as User);
  await em.persist(user).flush();
  return { user, link: user.getEditLink() };
}

async function main(args: string[]) {
  const [username, email, name] = args;
  if (!username || !email) {
    console.error("gebruik: create-admin <gebruikersnaam> <e-mail> [naam]");
    return 1;
  }
  // alleen fouten van de app tonen; de uitvoer van dit commando gaat via console
  winston.configure({ transports: [new winston.transports.Console({ level: "error" })] });
  const orm = await MikroORM.init(mikroOrmOptions());
  try {
    const { user, link } = await createAdmin(orm.em.fork(), { username, email, name });
    console.log(`Beheerder ${user.username} aangemaakt.`);
    console.log(`Wachtwoord instellen (geef deze link alleen aan ${user.name}):`);
    console.log(link);
    return 0;
  } catch (error) {
    if (!(error instanceof CreateAdminError)) throw error;
    console.error(`Niet aangemaakt: ${error.message}`);
    return 1;
  } finally {
    await orm.close();
  }
}

// alleen als script, niet bij importeren (tests); via het echte pad, want in de
// image is node_modules/@theater-tickets/api een symlink
const startedAsScript = !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (startedAsScript) {
  process.exitCode = await main(process.argv.slice(2));
}
