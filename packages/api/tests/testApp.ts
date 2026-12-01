/**
 * Eén plek waar de tests de app opstarten. De tests gebruiken alleen wat hier
 * wordt teruggegeven; bij de overstap naar NestJS hoeft alleen dit bestand mee.
 */
import { EntityManager } from "@mikro-orm/core";
import { Application } from "express";
import Container from "typedi";
import { createApp } from "../app";
import { MOLLIECLIENT } from "../helpers/MollieClient";
import { MollieClient as MockMollieClient } from "./integration/mollie/MockMollieClient";
import { FakeQueues } from "./fakeQueues";

export interface TestApp {
  /** voor supertest: `request(t.http)` */
  http: Application;
  /** eigen EntityManager (fork) voor het klaarzetten en controleren van data */
  em: EntityManager;
  queues: FakeQueues;
  close(): Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const http = await createApp({ startQueues: false });

  Container.set(MOLLIECLIENT, new MockMollieClient());

  const queues = new FakeQueues();
  for (const [name, queue] of queues.all()) {
    Container.set(`${name}Queue`, queue);
  }

  const em = (Container.get("em") as EntityManager).fork();

  return {
    http,
    em,
    queues,
    close: () => em.getConnection().close(),
  };
}
