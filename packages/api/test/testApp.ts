/**
 * Eén plek waar de tests de app opstarten. De tests gebruiken alleen wat hier
 * wordt teruggegeven (zelfde vorm als packages/api/tests/testApp.ts).
 */
import { Test } from "@nestjs/testing";
import type { Type } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import type { Server } from "node:http";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/app.js";
import { QueuesModule } from "../src/queues/queues.module.js";
import { FakeQueues, fakeQueuesModule } from "./fakeQueues.js";
import { PROCESSORS } from "../src/queues/processors/index.js";
import { MOLLIE_CLIENT } from "../src/mollie/mollie-client.js";
import { MollieClient as MockMollieClient } from "./mollie/MockMollieClient.js";
import { RateLimitGuard } from "../src/rate-limit/rate-limit.guard.js";

export interface TestApp {
  /** voor supertest: `request(t.http)` */
  http: Server;
  /** eigen EntityManager (fork) voor het klaarzetten en controleren van data */
  em: EntityManager;
  /** nep-queues (niet bij `echteQueues`) */
  queues: FakeQueues;
  /** een provider uit de app, bv. een processor */
  get<T>(type: Type<T>): T;
  close(): Promise<void>;
}

/**
 * @param echteQueues echte BullMQ-queues en -workers op de redis uit
 *   docker-compose.test.yml (voor een paar end-to-end-tests); standaard nep-queues
 * @param rateLimit de echte rate limiting (test/rate-limit.test.ts); standaard uit,
 *   want alle verzoeken van de tests komen van hetzelfde adres
 */
export async function createTestApp({ echteQueues = false, rateLimit = false } = {}): Promise<TestApp> {
  const queues = new FakeQueues();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MOLLIE_CLIENT)
    .useValue(new MockMollieClient().mollie);
  if (!echteQueues) {
    builder = builder.overrideModule(QueuesModule).useModule(fakeQueuesModule(queues));
  }
  if (!rateLimit) {
    builder = builder.overrideProvider(RateLimitGuard).useValue({ canActivate: () => true });
  }
  const moduleRef = await builder.compile();

  if (!echteQueues) {
    // de nep-queues voeren jobs direct uit met de echte processors
    for (const [name, processor] of Object.entries(PROCESSORS)) {
      queues.register(name as keyof typeof PROCESSORS, moduleRef.get(processor));
    }
  }

  const app = configureApp(moduleRef.createNestApplication());
  await app.init();

  return {
    http: app.getHttpServer(),
    em: moduleRef.get(EntityManager).fork() as EntityManager,
    queues,
    get: (type) => moduleRef.get(type, { strict: false }),
    close: () => app.close(),
  };
}
