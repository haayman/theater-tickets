import { Global, Module, type OnApplicationBootstrap } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { BullModule, getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import winston from "winston";
import config from "config";
import type { DefaultJobOptions } from "bullmq";
import { QUEUE_NAMES, type QueueName } from "./queue-names.js";
import { BULL_BOARD_ROUTE, bullBoardModules } from "./bull-board.js";

const DAG = 24 * 60 * 60;

/**
 * Queues die alles doorzoeken of over plaatsen beslissen: altijd één job
 * tegelijk, ook als er meerdere processen draaien.
 */
const EEN_TEGELIJK: QueueName[] = ["verwerkTekoop", "verwerkRefunds", "verwerkWachtlijst"];

/**
 * Standaard voor alle jobs:
 * - bij een fout opnieuw proberen met oplopende wachttijd (5s, 10s, 20s, ...);
 *   gooi een UnrecoverableError als herhalen geen zin heeft
 * - afgeronde jobs een week en mislukte een maand bewaren (anders groeit redis
 *   onbeperkt)
 */
export const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 6,
  backoff: { type: "exponential", delay: 5_000 },
  removeOnComplete: { age: 7 * DAG, count: 1_000 },
  removeOnFail: { age: 30 * DAG },
};

/**
 * Echte BullMQ-queues (redis). In de tests vervangen door FakeQueuesModule
 * via `overrideModule(QueuesModule)`.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({
        connection: config.get("redis"),
        prefix: `${config.get("name")}-${process.env.NODE_ENV || "dev"}`,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    }),
    BullModule.registerQueue(...QUEUE_NAMES.map((name) => ({ name }))),
    ...bullBoardModules(),
  ],
  exports: [BullModule],
})
export class QueuesModule implements OnApplicationBootstrap {
  constructor(private readonly moduleRef: ModuleRef) {}

  /** log welke queues (met prefix) op welke redis gebruikt worden */
  async onApplicationBootstrap() {
    const { host, port } = config.get<{ host: string; port: number }>("redis");
    winston.info(`queues op redis ${host}:${port}:`);
    for (const name of QUEUE_NAMES) {
      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      const eenTegelijk = EEN_TEGELIJK.includes(name);
      if (eenTegelijk) {
        await queue.setGlobalConcurrency(1);
      }
      winston.info(`   ${queue.qualifiedName}${eenTegelijk ? " (één tegelijk)" : ""}`);
    }
    winston.info(
      `queue-overzicht op ${BULL_BOARD_ROUTE} (beheer → queues${config.has("bullBoard.user") ? ", of met basic auth" : ""})`,
    );
  }
}
