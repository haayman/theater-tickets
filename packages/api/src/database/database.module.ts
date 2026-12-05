import { Module } from "@nestjs/common";
import { MikroOrmModule } from "@mikro-orm/nestjs";
import { LoadStrategy } from "@mikro-orm/core";
import { MySqlDriver } from "@mikro-orm/mysql";
import { ReflectMetadataProvider } from "@mikro-orm/decorators/legacy";
import config from "config";
import { entities } from "../entities/index.js";

type ConnectionConfig = {
  host: string;
  port?: number;
  user: string;
  database: string;
  password: string;
  debug?: boolean;
};

/** verbinding met de database uit config `database.connection`; ook voor de cli */
export function mikroOrmOptions() {
  const { host, port, user, database, password, debug } = config.get<ConnectionConfig>("database.connection");
  return {
    driver: MySqlDriver,
    entities,
    metadataProvider: ReflectMetadataProvider,
    host,
    port,
    user,
    password,
    dbName: database,
    // zoals in de oude app: datums in lokale tijd, relaties via aparte queries
    forceUtcTimezone: false,
    loadStrategy: LoadStrategy.SELECT_IN,
    debug: !!debug,
  };
}

@Module({
  imports: [
    MikroOrmModule.forRootAsync({
      driver: MySqlDriver,
      useFactory: mikroOrmOptions,
    }),
  ],
})
export class DatabaseModule {}
