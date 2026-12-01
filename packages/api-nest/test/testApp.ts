/**
 * Eén plek waar de tests de app opstarten. De tests gebruiken alleen wat hier
 * wordt teruggegeven (zelfde vorm als packages/api/tests/testApp.ts).
 */
import { Test } from "@nestjs/testing";
import { EntityManager } from "@mikro-orm/mysql";
import type { Server } from "node:http";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/app.js";

export interface TestApp {
  /** voor supertest: `request(t.http)` */
  http: Server;
  /** eigen EntityManager (fork) voor het klaarzetten en controleren van data */
  em: EntityManager;
  close(): Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

  const app = configureApp(moduleRef.createNestApplication());
  await app.init();

  return {
    http: app.getHttpServer(),
    em: moduleRef.get(EntityManager).fork() as EntityManager,
    close: () => app.close(),
  };
}
