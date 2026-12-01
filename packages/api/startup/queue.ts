import { Job, Queue, QueueEvents, Worker } from "bullmq";
import { reserveringUpdated } from "../handlers/reserveringUpdated";
import { reserveringCreated } from "../handlers/reserveringCreated";
import { reserveringDeleted } from "../handlers/reserveringDeleted";
import { verwerkWachtlijst } from "../handlers/verwerkWachtlijst";
import { verwerkTekoop } from "../handlers/verwerkTekoop";
import { verwerkRefunds } from "../handlers/RefundHandler";
import winston from "winston";
import Container from "typedi";
import config from "config";

const appName = config.get("name");
const prefix = `${appName}-${process.env.NODE_ENV || "dev"}`;

export const connection = config.get("redis");

/**
 * Alle queues met hun handler. De queue staat in de Container onder `${naam}Queue`
 * en wordt gebruikt als `queue.add(naam, data)`.
 * Gedeeld met de tests (zie tests/fakeQueues.ts).
 * (paymentReceived is geen queue: routes/payment.ts roept die handler direct aan.)
 */
export const queueHandlers = {
  verwerkTekoop,
  reserveringUpdated,
  reserveringCreated,
  reserveringDeleted,
  verwerkWachtlijst,
  verwerkRefunds,
} satisfies Record<string, (data: any) => Promise<unknown>>;

export type QueueName = keyof typeof queueHandlers;

function createQueue(connection, queueName: string, handler): Queue {
  queueName = `${prefix}-${queueName}`;
  winston.info(queueName);

  const queue = new Queue(queueName, {
    // prefix,
    connection,
    // @ts-ignore
    settings: { maxStalledCount: 0, lockDuration: 3000 },
  });
  const worker = new Worker(
    queueName,
    (job: Job) => {
      return handler(job.data);
    },
    { connection },
  );
  worker.on("error", (e) => {
    winston.error(e);
  });

  const queueEvents = new QueueEvents(queueName, { connection });
  const jobs = new Map([]);
  queueEvents.on("added", async (job) => {
    winston.info("added", job);
    jobs.set(job.jobId, job);
  });
  queueEvents.on("completed", async (job) => {
    winston.info("completed", { job: jobs.get(job.jobId) });
    jobs.delete(job.jobId);
  });
  queueEvents.on("failed", async (job) => {
    winston.info("failed", { job: jobs.get(job.jobId) });
    jobs.delete(job.jobId);
  });

  return queue;
}

export async function queue() {
  const queues: Queue[] = [];
  for (const [name, handler] of Object.entries(queueHandlers)) {
    const q = createQueue(connection, name, handler);
    Container.set(`${name}Queue`, q);
    queues.push(q);
  }
  Container.set("queues", queues);
}
