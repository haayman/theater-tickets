import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mysql, { type Connection } from "mysql2/promise";
import config from "config";
import { runMigrations } from "../src/database/run-migrations.js";

/**
 * De runner zelf, met migraties in een tijdelijke map en een eigen database
 * (niet tickets_test: die gebruiken de andere suites). Dat de echte migraties een
 * werkend schema opleveren, bewijzen alle andere suites: test/global-setup.ts bouwt
 * hun database ermee op.
 */

const DATABASE = "migrations_test";
const server = config.get<{ host: string; port: number; user: string; password: string }>("database.connection");
const options = { host: server.host, port: server.port, user: server.user, password: server.password };

let admin: Connection;
let directory: string;

/** een migratie in de tijdelijke map */
function migration(file: string, content: string) {
  fs.writeFileSync(path.join(directory, file), content);
}

const migrate = () => runMigrations({ ...options, database: DATABASE }, directory);

async function tables(): Promise<string[]> {
  const [rows] = await admin.query(
    "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? ORDER BY table_name",
    [DATABASE],
  );
  return (rows as { name: string }[]).map((row) => row.name);
}

async function recorded(): Promise<string[]> {
  const [rows] = await admin.query(`SELECT name FROM ${DATABASE}.migrations ORDER BY name`);
  return (rows as { name: string }[]).map((row) => row.name);
}

beforeAll(async () => {
  admin = await mysql.createConnection(options);
});

afterAll(async () => {
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE}`);
  await admin.end();
});

beforeEach(async () => {
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE}`);
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "migraties-"));
});

afterEach(() => {
  fs.rmSync(directory, { recursive: true, force: true });
});

describe("migraties uitvoeren", () => {
  it("een lege database krijgt alle migraties, op volgorde van de naam", async () => {
    migration("0002_kleur.sql", "ALTER TABLE users ADD kleur varchar(20);");
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY);");

    expect(await migrate()).toEqual(["0001_initial_schema", "0002_kleur"]);
    expect(await recorded()).toEqual(["0001_initial_schema", "0002_kleur"]);
  });

  it("een tweede keer doet niets", async () => {
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY);");
    await migrate();

    expect(await migrate()).toEqual([]);
  });

  it("een .sql-bestand mag meerdere statements bevatten, ook een trigger zonder DELIMITER", async () => {
    migration(
      "0001_initial_schema.sql",
      `CREATE TABLE users (id int PRIMARY KEY, naam varchar(20));
       CREATE TRIGGER users_before_insert BEFORE INSERT ON users
       FOR EACH ROW BEGIN
         SET NEW.naam = UPPER(NEW.naam);
       END;`,
    );
    await migrate();

    await admin.query(`INSERT INTO ${DATABASE}.users VALUES (1, 'anna')`);
    const [rows] = await admin.query(`SELECT naam FROM ${DATABASE}.users`);
    expect(rows).toEqual([{ naam: "ANNA" }]);
  });

  it("een .js-bestand krijgt de verbinding, bv. om gegevens om te zetten", async () => {
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY, naam varchar(20));");
    migration(
      "0002_namen.js",
      `export default async function (connection) {
         await connection.query("INSERT INTO users VALUES (1, 'bert')");
       }`,
    );
    await migrate();

    const [rows] = await admin.query(`SELECT naam FROM ${DATABASE}.users`);
    expect(rows).toEqual([{ naam: "bert" }]);
  });

  it("andere bestanden in de map worden overgeslagen", async () => {
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY);");
    migration("LEESMIJ.md", "geen migratie");

    expect(await migrate()).toEqual(["0001_initial_schema"]);
  });
});

describe("een database van vóór de migraties", () => {
  it("het eerste schema wordt alleen genoteerd, de rest uitgevoerd", async () => {
    // zoals productie: de tabellen bestaan al, er is nog geen tabel migrations
    await admin.query(`CREATE TABLE ${DATABASE}.users (id int PRIMARY KEY)`);
    // zou falen als hij werd uitgevoerd: de tabel bestaat al
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY);");
    migration("0002_kleur.sql", "ALTER TABLE users ADD kleur varchar(20);");

    expect(await migrate()).toEqual(["0002_kleur"]);
    expect(await recorded()).toEqual(["0001_initial_schema", "0002_kleur"]);
  });
});

describe("een mislukte migratie", () => {
  beforeEach(() => {
    migration("0001_initial_schema.sql", "CREATE TABLE users (id int PRIMARY KEY);");
    migration("0002_fout.sql", "ALTER TABLE bestaat_niet ADD kleur varchar(20);");
    migration("0003_daarna.sql", "CREATE TABLE daarna (id int PRIMARY KEY);");
  });

  it("stopt de runner met een fout", async () => {
    await expect(migrate()).rejects.toThrow(/bestaat_niet/);
  });

  it("wordt niet genoteerd, zodat hij de volgende keer opnieuw draait", async () => {
    await migrate().catch(() => undefined);
    expect(await recorded()).toEqual(["0001_initial_schema"]);
  });

  it("houdt de migraties erna tegen", async () => {
    await migrate().catch(() => undefined);
    expect(await tables()).not.toContain("daarna");
  });
});

it("een .js-bestand zonder default-functie geeft een fout", async () => {
  migration("0001_initial_schema.js", "export const iets = 1;");
  await expect(migrate()).rejects.toThrow(/default-functie/);
});
