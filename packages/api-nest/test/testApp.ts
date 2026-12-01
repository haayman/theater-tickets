/**
 * Eén plek waar de tests de app opstarten. De tests gebruiken alleen wat hier
 * wordt teruggegeven (zelfde vorm als packages/api/tests/testApp.ts).
 */
import { Test } from "@nestjs/testing";
import { EntityManager } from "@mikro-orm/mysql";
import type { Server } from "node:http";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/app.js";
import { QueuesModule } from "../src/queues/queues.module.js";
import { FakeQueues, fakeQueuesModule } from "./fakeQueues.js";

export interface TestApp {
  /** voor supertest: `request(t.http)` */
  http: Server;
  /** eigen EntityManager (fork) voor het klaarzetten en controleren van data */
  em: EntityManager;
  queues: FakeQueues;
  close(): Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const queues = new FakeQueues();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideModule(QueuesModule)
    .useModule(fakeQueuesModule(queues))
    .compile();

  const app = configureApp(moduleRef.createNestApplication());
  await app.init();

  return {
    http: app.getHttpServer(),
    em: moduleRef.get(EntityManager).fork() as EntityManager,
    queues,
    close: () => app.close(),
  };
}
