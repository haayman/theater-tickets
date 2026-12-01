import { queueHandlers, QueueName } from "../startup/queue";

export interface RecordedJob {
  queue: QueueName;
  name: string;
  data: unknown;
}

/**
 * Vervanger voor de BullMQ-queues in tests.
 *
 * Elke `add()` wordt vastgelegd in `jobs` en de handler wordt direct (synchroon,
 * binnen de request) uitgevoerd. Zo is na een HTTP-call alle afgeleide verwerking
 * (mails, refunds, wachtlijst) klaar.
 *
 * Alleen `add(name, data)` wordt geïmplementeerd: dat is ook de API van een
 * geïnjecteerde BullMQ-queue in NestJS, zodat dit later als `overrideProvider`
 * gebruikt kan worden.
 */
export class FakeQueues {
  readonly jobs: RecordedJob[] = [];

  /** queue-object voor één queue, met dezelfde `add()` als BullMQ */
  queue(queue: QueueName) {
    return {
      add: async (name: string, data: unknown) => {
        this.jobs.push({ queue, name, data });
        await queueHandlers[queue](data as never);
      },
    };
  }

  /** alle queues als [naam, queue]-paren */
  all() {
    return (Object.keys(queueHandlers) as QueueName[]).map(
      (name) => [name, this.queue(name)] as const,
    );
  }

  /** jobs die op een bepaalde queue zijn gezet */
  jobsFor(queue: QueueName) {
    return this.jobs.filter((job) => job.queue === queue);
  }

  reset() {
    this.jobs.length = 0;
  }
}
