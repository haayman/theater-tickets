import { Global, Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import config from "config";
import { QUEUE_NAMES } from "./queue-names.js";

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
      }),
    }),
    BullModule.registerQueue(...QUEUE_NAMES.map((name) => ({ name }))),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
