import { Global, Module } from "@nestjs/common";
import winston from "winston";
import { getQueueToken } from "@nestjs/bullmq";
import { QUEUE_NAMES, type JobQueue, type QueueName } from "../src/queues/queue-names.js";

export interface RecordedJob {
  queue: QueueName;
  name: string;
  data: unknown;
  verwerkt: boolean;
  /** fout uit de processor (in productie: BullMQ probeert het opnieuw) */
  error?: Error;
}

type Processor = { process(job: { name: string; data: unknown }): Promise<unknown> };

/**
 * Vervanger voor de BullMQ-queues in tests.
 *
 * Elke `add()` wordt vastgelegd in `jobs` en, als er een processor voor de
 * queue is geregistreerd, direct (binnen de request) uitgevoerd. Zo is na een
 * HTTP-call alle afgeleide verwerking (mails, refunds, wachtlijst) klaar.
 *
 * Net als bij BullMQ komt een fout in de processor niet bij de aanroeper van
 * `add()` terecht; hij wordt vastgelegd bij de job (zie `failed()`).
 *
 * Met `handmatig()` blijven jobs staan tot `drain()`: zo kun je ook de toestand
 * vlak na een request testen (job aangemaakt, nog niet verwerkt).
 */
export class FakeQueues {
  readonly jobs: RecordedJob[] = [];
  private readonly processors = new Map<QueueName, Processor>();
  private direct = true;

  register(queue: QueueName, processor: Processor) {
    this.processors.set(queue, processor);
  }

  queue(queue: QueueName): JobQueue {
    return {
      add: async (name: string, data: unknown) => {
        const job: RecordedJob = { queue, name, data, verwerkt: false };
        this.jobs.push(job);
        if (this.direct) {
          await this.verwerk(job);
        }
      },
    };
  }

  private async verwerk(job: RecordedJob) {
    job.verwerkt = true;
    try {
      await this.processors.get(job.queue)?.process({ name: job.name, data: job.data });
    } catch (e) {
      job.error = e as Error;
      winston.warn(`job ${job.queue} mislukt: ${(e as Error).message}`);
    }
  }

  /** jobs niet meer direct uitvoeren, maar pas bij drain() */
  handmatig() {
    this.direct = false;
  }

  /** voer alle wachtende jobs uit, ook de jobs die daarbij worden aangemaakt */
  async drain() {
    let job: RecordedJob | undefined;
    while ((job = this.jobs.find((j) => !j.verwerkt))) {
      await this.verwerk(job);
    }
  }

  /** jobs die nog niet zijn uitgevoerd */
  wachtend() {
    return this.jobs.filter((job) => !job.verwerkt);
  }

  /** jobs die op een bepaalde queue zijn gezet */
  jobsFor(queue: QueueName) {
    return this.jobs.filter((job) => job.queue === queue);
  }

  /** jobs waarvan de processor een fout gaf */
  failed() {
    return this.jobs.filter((job) => job.error);
  }

  /** jobs wissen en terug naar direct uitvoeren */
  reset() {
    this.jobs.length = 0;
    this.direct = true;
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
