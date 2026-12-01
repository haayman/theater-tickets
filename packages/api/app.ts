import "reflect-metadata";
import express, { Application } from "express";
import { logging } from "./startup/logging";
import { database } from "./startup/database";
import { routes } from "./startup/routes";
import { queue } from "./startup/queue";
import { di } from "./startup/di";

export interface CreateAppOptions {
  /** echte BullMQ-queues + workers starten (tests gebruiken nep-queues) */
  startQueues?: boolean;
}

export async function createApp({
  startQueues = true,
}: CreateAppOptions = {}): Promise<Application> {
  const app = express();

  logging();
  di();
  await database();
  if (startQueues) {
    await queue();
  }
  routes(app);

  return app;
}
