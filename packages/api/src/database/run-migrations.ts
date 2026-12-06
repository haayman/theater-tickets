import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import mysql, { type Connection, type ConnectionOptions } from "mysql2/promise";
import winston from "winston";

/**
 * Databasemigraties: `.sql`- en `.js`-bestanden in database/migrations, op naam
 * gesorteerd (0001_…, 0002_…). Wat al gedraaid is, staat in de tabel `migrations`.
 *
 * - Een `.sql`-bestand gaat in één keer naar MySQL; het mag meerdere statements
 *   bevatten, ook triggers en procedures (zonder DELIMITER).
 * - Een `.js`-bestand exporteert een default-functie die de verbinding krijgt
 *   (mysql2/promise), voor wat niet in SQL past, zoals gegevens omzetten:
 *
 *       export default async function (connection) {
 *         const [rows] = await connection.query("SELECT id, description FROM voorstellingen");
 *         …
 *       }
 *
 * MySQL voert DDL niet in een transactie uit: een migratie die halverwege faalt,
 * moet je met de hand afmaken of terugdraaien. De runner stopt bij de eerste fout
 * en noteert die migratie niet.
 */

/** de map met migraties, vanuit src/database en dist/database even ver weg */
export const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../database/migrations",
);

const MIGRATIONS_TABLE = "migrations";

/**
 * Het schema van vóór de migraties. Een database die al bestond (wel `users`,
 * nog geen tabel `migrations`) heeft dit al: daar wordt hij alleen genoteerd.
 */
const INITIAL_SCHEMA = "0001_initial_schema";

/** voorkomt dat twee processen tegelijk migreren (bv. twee containers) */
const LOCK_NAME = "theater-tickets-migrations";
const LOCK_TIMEOUT_SECONDS = 60;

type MigrationFunction = (connection: Connection) => unknown;

/** voert de openstaande migraties uit en geeft hun namen terug */
export async function runMigrations(
  options: ConnectionOptions,
  directory: string = MIGRATIONS_DIR,
): Promise<string[]> {
  const connection = await mysql.createConnection({ ...options, multipleStatements: true });
  try {
    await acquireLock(connection);
    try {
      return await applyPending(connection, directory);
    } finally {
      await connection.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
    }
  } finally {
    await connection.end();
  }
}

async function applyPending(connection: Connection, directory: string): Promise<string[]> {
  // van vóór de migraties: wel tabellen, nog geen administratie
  const isExistingDatabase =
    !(await tableExists(connection, MIGRATIONS_TABLE)) && (await tableExists(connection, "users"));
  await connection.query(`CREATE TABLE IF NOT EXISTS \`${MIGRATIONS_TABLE}\` (
    name varchar(255) NOT NULL PRIMARY KEY,
    applied_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  if (isExistingDatabase) {
    winston.info(`bestaande database: ${INITIAL_SCHEMA} wordt alleen genoteerd`);
    await connection.query(`INSERT INTO \`${MIGRATIONS_TABLE}\` (name) VALUES (?)`, [INITIAL_SCHEMA]);
  }

  const [rows] = await connection.query(`SELECT name FROM \`${MIGRATIONS_TABLE}\``);
  const applied = new Set((rows as { name: string }[]).map((row) => row.name));

  const pending = migrationFiles(directory).filter((file) => !applied.has(migrationName(file)));
  for (const file of pending) {
    const name = migrationName(file);
    winston.info(`migratie ${name}`);
    try {
      await apply(connection, path.join(directory, file));
    } catch (error) {
      winston.error(`migratie ${name} mislukt: ${(error as Error).message}`);
      throw error;
    }
    await connection.query(`INSERT INTO \`${MIGRATIONS_TABLE}\` (name) VALUES (?)`, [name]);
  }
  if (pending.length === 0) {
    winston.info("database is bij: geen migraties");
  }
  return pending.map(migrationName);
}

async function tableExists(connection: Connection, table: string): Promise<boolean> {
  const [rows] = await connection.query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?",
    [table],
  );
  return (rows as unknown[]).length > 0;
}

async function acquireLock(connection: Connection) {
  const [rows] = await connection.query("SELECT GET_LOCK(?, ?) AS locked", [LOCK_NAME, LOCK_TIMEOUT_SECONDS]);
  if ((rows as { locked: number }[])[0].locked !== 1) {
    throw new Error(`migraties: geen lock binnen ${LOCK_TIMEOUT_SECONDS} seconden`);
  }
}

function migrationFiles(directory: string): string[] {
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith(".sql") || file.endsWith(".js"))
    .sort();
}

const migrationName = (file: string) => path.parse(file).name;

async function apply(connection: Connection, file: string) {
  if (file.endsWith(".sql")) {
    await connection.query(fs.readFileSync(file, "utf8"));
    return;
  }
  const migration = (await import(pathToFileURL(file).href)) as { default?: MigrationFunction };
  if (typeof migration.default !== "function") {
    throw new Error(`${path.basename(file)}: een JavaScript-migratie exporteert een default-functie`);
  }
  await migration.default(connection);
}
