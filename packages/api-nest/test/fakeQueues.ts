import { Global, Module } from "@nestjs/common";
import { getQueueToken } from "@nestjs/bullmq";
import { QUEUE_NAMES, type JobQueue, type QueueName } from "../src/queues/queue-names.js";

export interface RecordedJob {
  queue: QueueName;
  name: string;
  data: unknown;
}

type Processor = { process(job: { name: string; data: unknown }): Promise<unknown> };

/**
 * Vervanger voor de BullMQ-queues in tests.
 *
 * Elke `add()` wordt vastgelegd in `jobs` en, als er een processor voor de
 * queue is geregistreerd, direct (binnen de request) uitgevoerd. Zo is na een
 * HTTP-call alle afgeleide verwerking (mails, refunds, wachtlijst) klaar.
 */
export class FakeQueues {
  readonly jobs: RecordedJob[] = [];
  private readonly processors = new Map<QueueName, Processor>();

  register(queue: QueueName, processor: Processor) {
    this.processors.set(queue, processor);
  }

  queue(queue: QueueName): JobQueue {
    return {
      add: async (name: string, data: unknown) => {
        this.jobs.push({ queue, name, data });
        await this.processors.get(queue)?.process({ name, data });
      },
    };
  }

  /** jobs die op een bepaalde queue zijn gezet */
  jobsFor(queue: QueueName) {
    return this.jobs.filter((job) => job.queue === queue);
  }

  reset() {
    this.jobs.length = 0;
  }
}

/** vervangt QueuesModule: zelfde injectie-tokens, geen redis */
export function fakeQueuesModule(fake: FakeQueues) {
  @Global()
  @Module({
    providers: QUEUE_NAMES.map((name) => ({
      provide: getQueueToken(name),
      useValue: fake.queue(name),
    })),
    exports: QUEUE_NAMES.map((name) => getQueueToken(name)),
  })
  class FakeQueuesModule {}
  return FakeQueuesModule;
}
