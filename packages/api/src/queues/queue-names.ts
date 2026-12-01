/**
 * Alle queues. Een job wordt toegevoegd met `queue.add(naam, data)` op de
 * geïnjecteerde queue: `@InjectQueue("verwerkWachtlijst") queue: Queue`.
 */
export const QUEUE_NAMES = [
  "paymentReceived",
  "verwerkTekoop",
  "reserveringUpdated",
  "reserveringCreated",
  "reserveringDeleted",
  "verwerkWachtlijst",
  "verwerkRefunds",
  "mail",
] as const;

export type QueueName = (typeof QUEUE_NAMES)[number];

/** het deel van de BullMQ-Queue dat de app gebruikt (zodat tests een nep-queue kunnen geven) */
export interface JobQueue {
  add(name: string, data: unknown): Promise<unknown>;
}
